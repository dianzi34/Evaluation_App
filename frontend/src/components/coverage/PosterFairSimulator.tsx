// @ts-nocheck — ported from simulator artifact; tighten types in a later migration step
import { useState, useEffect, useRef, useCallback } from 'react';

const NU = "#C8102E";
const TARGET_EJ = 3;
const TARGET_SJ = 2;
const MIN_EJ = 2;
const EVENT_DURATION = 180;
const DEFAULT_CFG = { totalPosters: 70, confirmedEJ: 21, confirmedSJ: 20, ejPoolSize: 30, sjPoolSize: 25, latePct: 20 };

const ISSUE_TYPES = [
  { id: "offline3",    label: "3 judges offline",           desc: "Removes 3 random active judges." },
  { id: "offline1",    label: "1 judge offline",             desc: "Removes 1 random active judge." },
  { id: "slow_wave",   label: "Scoring speed drops",         desc: "All judges slow for 20 minutes." },
  { id: "late_surge",  label: "5 late arrivals",             desc: "5 judges re-queued as late." },
  { id: "poster_skip", label: "10 posters lose assignments", desc: "10 posters enter Gap Pool." },
];

function randSpeed() {
  const r = Math.random();
  return r < 0.25 ? { label: "Fast", color: "#16a34a" }
       : r < 0.80 ? { label: "Normal", color: "#2563eb" }
       :            { label: "Slow", color: "#ea580c" };
}

function deriveConfig(cfg) {
  const ej = cfg.confirmedEJ || 1;
  return {
    initialTasks: Math.floor((cfg.totalPosters * TARGET_EJ) / ej),
    maxLoad: Math.ceil((cfg.totalPosters * TARGET_EJ) / (ej * 0.9)),
  };
}

function initJudges(cfg) {
  const out = [];
  const { confirmedEJ, confirmedSJ, ejPoolSize, sjPoolSize, latePct, totalPosters } = cfg;
  const { initialTasks, maxLoad } = deriveConfig(cfg);

  for (let i = 0; i < (ejPoolSize || confirmedEJ); i++) {
    const confirmed = i < confirmedEJ;
    const late = confirmed && i >= confirmedEJ * (1 - latePct / 100);
    out.push({
      id: confirmed ? `EJ${i+1}` : `EJ-buf${i+1}`,
      type: "EJ", accountNum: i + 1, accountType: "EJ",
      arrivalTime: !confirmed ? 85 : late ? 90 + Math.floor(Math.random() * 40) : Math.floor(Math.random() * 15),
      posters: [], completed: [], draft: [], scored: 0,
      state: confirmed ? "Pending" : "Buffer",
      checkedIn: false, offline: false, isBuffer: !confirmed,
      speed: randSpeed(), alertedSlow: false, stage1Done: false,
      initialTasks, maxLoad, checkinTime: null,
    });
  }

  const sjInit = Math.floor(totalPosters * TARGET_SJ / Math.max(confirmedSJ, 1));
  for (let i = 0; i < (sjPoolSize || confirmedSJ); i++) {
    const confirmed = i < confirmedSJ;
    const late = confirmed && i >= confirmedSJ * (1 - latePct / 100);
    out.push({
      id: confirmed ? `SJ${i+1}` : `SJ-buf${i+1}`,
      type: "SJ", accountNum: i + 1, accountType: "SJ",
      arrivalTime: !confirmed ? 85 : late ? 90 + Math.floor(Math.random() * 40) : Math.floor(Math.random() * 15),
      posters: [], completed: [], draft: [], scored: 0,
      state: confirmed ? "Pending" : "Buffer",
      checkedIn: false, offline: false, isBuffer: !confirmed,
      speed: randSpeed(), alertedSlow: false, stage1Done: false,
      initialTasks: sjInit, maxLoad: sjInit + 2, checkinTime: null,
    });
  }
  return out;
}

function initPosters(n) {
  return Array.from({ length: n }, (_, i) => ({ id: i + 1, ejCount: 0, sjCount: 0, assignedJudges: [] }));
}

function posterColor(p, deg) {
  const ejT = deg ? MIN_EJ : TARGET_EJ;
  if (p.ejCount >= ejT && p.sjCount >= TARGET_SJ) return "#16a34a";
  const t = p.ejCount + p.sjCount;
  if (t === 0) return "var(--color-border-secondary)";
  if (t <= 2) return "#dc2626";
  if (t <= 4) return "#ea580c";
  return "#ca8a04";
}

function calcCoverage(ps, deg) {
  const ejT = deg ? MIN_EJ : TARGET_EJ;
  const total = ps.length * ejT;
  const filled = ps.reduce((a, p) => a + Math.min(p.ejCount, ejT), 0);
  return total ? ((filled / total) * 100).toFixed(1) : "0.0";
}

function getDynamicSpeed(judge, currentTime) {
  const elapsed = judge.checkinTime !== null ? currentTime - judge.checkinTime : 0;
  const done = judge.completed ? judge.completed.length : 0;
  if (done < 2 || elapsed < 5) return null;
  return elapsed / done;
}

function feasibilityCheck(judge, currentTime) {
  if (!judge.checkedIn || judge.offline || !judge.posters.length) return null;
  const remaining = EVENT_DURATION - currentTime;
  const done = (judge.completed || []).length;
  const unscored = judge.posters.length - done;
  const dynSpeed = getDynamicSpeed(judge, currentTime);
  const mpp = dynSpeed !== null ? dynSpeed : (judge.speed.label === "Fast" ? 8 : judge.speed.label === "Normal" ? 15 : 25);
  if (unscored * mpp > remaining && unscored > 0) {
    const canFinish = Math.floor(remaining / mpp);
    const draftSet = new Set(judge.draft || []);
    const uPs = judge.posters.filter(pid => !done || !(judge.completed || []).includes(pid));
    return {
      deficit: Math.ceil(unscored * mpp - remaining),
      canFinish, mustDrop: unscored - canFinish,
      unscored, timeLeft: remaining, mpp,
      posterIds: uPs,
      unstartedCount: uPs.filter(p => !draftSet.has(p)).length,
      draftCount: uPs.filter(p => draftSet.has(p)).length,
    };
  }
  return null;
}

// ── UI primitives ─────────────────────────────────────────────────────────────
function Btn({ children, onClick, variant, disabled, active, style }) {
  variant = variant || "ghost"; disabled = !!disabled; style = style || {};
  const V = {
    ghost:   { bg: "transparent",  border: "0.5px solid var(--color-border-secondary)", color: "var(--color-text-secondary)" },
    primary: { bg: NU,             border: `1.5px solid ${NU}`,                          color: "#fff" },
    danger:  { bg: "#fef2f2",      border: "0.5px solid #fecaca",                         color: "#b91c1c" },
    warning: { bg: "#fffbeb",      border: "0.5px solid #fde68a",                         color: "#92400e" },
    success: { bg: "#f0fdf4",      border: "0.5px solid #bbf7d0",                         color: "#15803d" },
    seg:     { bg: active ? "var(--color-background-primary)" : "transparent",
               border: "none", color: active ? "var(--color-text-primary)" : "var(--color-text-tertiary)",
               boxShadow: active ? "0 0 0 0.5px var(--color-border-secondary)" : "none" },
  };
  const v = V[variant] || V.ghost;
  return (
    <button disabled={disabled} onClick={onClick} style={{
      display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5,
      padding: "7px 14px", fontSize: 12, fontWeight: 600, borderRadius: 8,
      cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.4 : 1, lineHeight: 1,
      background: v.bg, border: v.border, color: v.color, boxShadow: v.boxShadow || "none", ...style,
    }}>{children}</button>
  );
}

function stateColor(s) {
  if (s === "Assigned")    return { c: "#15803d", b: "#f0fdf4" };
  if (s === "Offline")     return { c: "#b91c1c", b: "#fef2f2" };
  if (s === "Max reached") return { c: "#92400e", b: "#fffbeb" };
  if (s === "Waiting")     return { c: "#1d4ed8", b: "#eff6ff" };
  if (s === "Buffer")      return { c: "#6d28d9", b: "#f5f3ff" };
  if (s === "Standby")     return { c: "#6d28d9", b: "#f5f3ff" };
  if (s === "Slow ⚠")     return { c: "#b45309", b: "#fffbeb" };
  return { c: "var(--color-text-tertiary)", b: "var(--color-background-secondary)" };
}

function StatPill({ label, value, accent }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 60 }}>
      <span style={{ fontSize: 10, color: "var(--color-text-tertiary)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</span>
      <span style={{ fontSize: 20, fontWeight: 700, lineHeight: 1, color: accent || "var(--color-text-primary)", fontVariantNumeric: "tabular-nums" }}>{value}</span>
    </div>
  );
}

function ProgressBar({ val, max, color, h }) {
  return (
    <div style={{ background: "var(--color-background-tertiary)", borderRadius: 3, height: h || 5, overflow: "hidden" }}>
      <div style={{ height: "100%", borderRadius: 3, width: `${max ? Math.round((val / max) * 100) : 0}%`, background: color || "#16a34a", transition: "width 0.5s" }} />
    </div>
  );
}

function NumStepper({ label, hint, value, min, max, step, onChange }) {
  step = step || 1;
  const clamp = (n) => Math.max(min, Math.min(max, Number.isFinite(n) ? n : min));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-primary)" }}>{label}</div>
      {hint && <div style={{ fontSize: 10, color: "var(--color-text-tertiary)" }}>{hint}</div>}
      <div style={{ display: "inline-flex", alignItems: "center", border: "0.5px solid var(--color-border-secondary)", borderRadius: 8, overflow: "hidden", alignSelf: "flex-start" }}>
        <button onClick={() => onChange(Math.max(min, value - step))} style={{ width: 30, height: 30, border: "none", borderRight: "0.5px solid var(--color-border-tertiary)", background: "var(--color-background-secondary)", color: "var(--color-text-secondary)", cursor: "pointer", fontSize: 15, display: "flex", alignItems: "center", justifyContent: "center" }}>−</button>
        <input
          type="number"
          value={value}
          min={min}
          max={max}
          onChange={(e) => {
            const raw = e.target.value;
            if (raw === "") return;
            const parsed = Number(raw);
            if (!Number.isNaN(parsed)) onChange(clamp(parsed));
          }}
          onBlur={(e) => {
            const parsed = Number(e.target.value);
            onChange(clamp(parsed));
          }}
          style={{
            width: 62,
            height: 30,
            border: "none",
            outline: "none",
            textAlign: "center",
            fontSize: 13,
            fontWeight: 700,
            color: "var(--color-text-primary)",
            background: "var(--color-background-primary)",
          }}
        />
        <button onClick={() => onChange(Math.min(max, value + step))} style={{ width: 30, height: 30, border: "none", borderLeft: "0.5px solid var(--color-border-tertiary)", background: "var(--color-background-secondary)", color: "var(--color-text-secondary)", cursor: "pointer", fontSize: 15, display: "flex", alignItems: "center", justifyContent: "center" }}>+</button>
      </div>
    </div>
  );
}

// ── Time bar ──────────────────────────────────────────────────────────────────
function TimeBar({ time, stage }) {
  const pct = Math.round((time / EVENT_DURATION) * 100);
  const hrs = Math.floor(time / 60);
  const mins = time % 60;
  const remaining = EVENT_DURATION - time;
  const remHrs = Math.floor(remaining / 60);
  const remMins = remaining % 60;
  const ticks = [0, 30, 60, 90, 120, 150, 180];
  return (
    <div style={{ padding: "10px 20px", background: "var(--color-background-primary)", borderBottom: "0.5px solid var(--color-border-tertiary)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
          <span style={{ fontSize: 18, fontWeight: 700, color: "var(--color-text-primary)", fontVariantNumeric: "tabular-nums" }}>
            {hrs > 0 ? `${hrs}h ` : ""}{mins}m
          </span>
          <span style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>elapsed</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: stage === 1 ? "#f59e0b" : "#16a34a" }} />
            <span style={{ fontSize: 11, fontWeight: 600, color: "var(--color-text-secondary)" }}>{stage === 1 ? "Stage 1" : "Stage 2"}</span>
          </div>
          <span style={{ fontSize: 11, color: remaining <= 30 ? NU : "var(--color-text-tertiary)", fontWeight: remaining <= 30 ? 700 : 400 }}>
            {remHrs > 0 ? `${remHrs}h ` : ""}{remMins}m remaining
          </span>
        </div>
      </div>
      <div style={{ position: "relative", height: 10, background: "var(--color-background-tertiary)", borderRadius: 5, overflow: "hidden" }}>
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${Math.min(pct, 50)}%`, background: stage === 1 ? "#f59e0b" : "#d1fae5", borderRadius: 5 }} />
        {pct > 50 && <div style={{ position: "absolute", left: "50%", top: 0, bottom: 0, width: `${pct - 50}%`, background: "#16a34a", borderRadius: 5 }} />}
        <div style={{ position: "absolute", left: "50%", top: 0, bottom: 0, width: 2, background: "var(--color-background-primary)", transform: "translateX(-50%)" }} />
        <div style={{ position: "absolute", left: `${pct}%`, top: -2, bottom: -2, width: 2, background: "var(--color-text-primary)", borderRadius: 1, transform: "translateX(-50%)" }} />
      </div>
      <div style={{ position: "relative", height: 16, marginTop: 2 }}>
        {ticks.map(t => (
          <div key={t} style={{ position: "absolute", left: `${(t / EVENT_DURATION) * 100}%`, transform: "translateX(-50%)", fontSize: 9, color: t === 90 ? "var(--color-text-primary)" : "var(--color-text-tertiary)", fontWeight: t === 90 ? 700 : 400 }}>
            {t === 0 ? "0" : t === 60 ? "1h" : t === 90 ? "S2" : t === 120 ? "2h" : t === 180 ? "3h" : `${t}m`}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Speed tab: heatmap grid ───────────────────────────────────────────────────
function SpeedTab({ judges, time, onRelease, onMarkOffline }) {
  const [selId, setSelId] = useState(null);
  const scoring = judges.filter(j => !j.isBuffer && !j.offline && j.checkedIn);
  const notCheckedIn = judges.filter(j => !j.isBuffer && !j.offline && !j.checkedIn);
  if (!scoring.length && !notCheckedIn.length) {
    return <div style={{ padding: "24px 0", textAlign: "center", fontSize: 12, color: "var(--color-text-tertiary)" }}>No judges available.</div>;
  }

  const sorted = [...scoring].sort((a, b) => {
    if (a.state === "Slow ⚠" && b.state !== "Slow ⚠") return -1;
    if (b.state === "Slow ⚠" && a.state !== "Slow ⚠") return 1;
    return a.id.localeCompare(b.id);
  });

  const maxPosters = Math.max(...sorted.map(j => j.posters.length), 1);

  const cellBg = (j, idx) => {
    const pid = j.posters[idx];
    if (pid === undefined) return "transparent";
    const completed = j.completed || [];
    if (completed.includes(pid)) return "#16a34a";
    // Assigned but not submitted yet.
    return "#dc2626";
  };

  const sel = selId ? sorted.find(j => j.id === selId) : null;
  const rem = EVENT_DURATION - time;
  const selDyn = sel ? getDynamicSpeed(sel, time) : null;
  const selMpp = selDyn !== null ? selDyn : (sel ? (sel.speed.label === "Fast" ? 8 : sel.speed.label === "Normal" ? 15 : 25) : 15);
  const selDone = sel ? (sel.completed || []).length : 0;
  const selUn = sel ? sel.posters.length - selDone : 0;
  const selCan = sel ? Math.floor(rem / selMpp) : 0;
  const selMust = sel ? Math.max(0, selUn - selCan) : 0;
  const selDSet = sel ? new Set(sel.draft || []) : new Set();
  const selUPs = sel ? sel.posters.filter(pid => !(sel.completed || []).includes(pid)) : [];
  const selUstartN = selUPs.filter(p => !selDSet.has(p)).length;
  const selDraftN = selUPs.filter(p => selDSet.has(p)).length;

  return (
    <div>
      <div style={{ display: "flex", gap: 10, marginBottom: 10, paddingBottom: 8, borderBottom: "0.5px solid var(--color-border-tertiary)", flexWrap: "wrap" }}>
        {[["transparent","Not started"],["#dc2626","In progress"],["#16a34a","Submitted"]].map(([c,l]) => (
          <span key={l} style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 10, color: "var(--color-text-secondary)" }}>
            <span style={{ width: 9, height: 9, borderRadius: 2, background: c, display: "inline-block", border: "0.5px solid var(--color-border-tertiary)" }} />{l}
          </span>
        ))}
        <span style={{ marginLeft: "auto", fontSize: 10, color: "var(--color-text-tertiary)" }}>click row to act</span>
      </div>

      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%", tableLayout: "fixed" }}>
          <colgroup>
            <col style={{ width: 54 }} />
            {Array.from({ length: maxPosters }, (_, i) => (
              <col key={i} style={{ width: Math.max(10, Math.min(18, 260 / maxPosters)) }} />
            ))}
            <col style={{ width: 36 }} />
          </colgroup>
          <thead>
            <tr>
              <th style={{ fontSize: 9, color: "var(--color-text-tertiary)", fontWeight: 600, textAlign: "left", padding: "0 4px 4px 0", borderBottom: "0.5px solid var(--color-border-tertiary)" }}>Judge</th>
              {Array.from({ length: maxPosters }, (_, i) => (
                <th key={i} style={{ fontSize: 7, color: "var(--color-text-tertiary)", fontWeight: 400, textAlign: "center", padding: "0 1px 4px", borderBottom: "0.5px solid var(--color-border-tertiary)" }}>{i+1}</th>
              ))}
              <th style={{ fontSize: 9, color: "var(--color-text-tertiary)", fontWeight: 600, textAlign: "right", padding: "0 0 4px 4px", borderBottom: "0.5px solid var(--color-border-tertiary)" }}>%</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map(j => {
              const done = (j.completed || []).length;
              const pct = j.posters.length ? Math.round((done / j.posters.length) * 100) : 0;
              const risk = j.state === "Slow ⚠";
              const isSel = selId === j.id;
              return (
                <tr key={j.id} onClick={() => setSelId(isSel ? null : j.id)}
                  style={{ cursor: "pointer", background: isSel ? "var(--color-background-secondary)" : risk ? "#fff8f8" : "transparent" }}>
                  <td style={{ padding: "3px 4px 3px 0", borderBottom: "0.5px solid var(--color-border-tertiary)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
                      {risk && <span style={{ fontSize: 8, color: NU }}>⚠</span>}
                      <span style={{ fontSize: 10, fontWeight: 700, color: risk ? NU : "var(--color-text-primary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{j.id}</span>
                    </div>
                  </td>
                  {Array.from({ length: maxPosters }, (_, idx) => {
                    const bg = cellBg(j, idx);
                    const pid = j.posters[idx];
                    return (
                      <td key={idx} title={pid ? `P${pid}` : "—"} style={{ padding: "3px 1px", borderBottom: "0.5px solid var(--color-border-tertiary)" }}>
                        <div style={{ height: 10, borderRadius: 2, background: bg, border: bg !== "transparent" ? "0.5px solid var(--color-border-tertiary)" : "none" }} />
                      </td>
                    );
                  })}
                  <td style={{ padding: "3px 0 3px 4px", textAlign: "right", borderBottom: "0.5px solid var(--color-border-tertiary)" }}>
                    <span style={{ fontSize: 10, fontWeight: 700, color: risk ? NU : pct === 100 ? "#16a34a" : "var(--color-text-tertiary)", fontVariantNumeric: "tabular-nums" }}>{pct}%</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {sel ? (
        <div style={{ marginTop: 10, padding: "12px 14px", borderRadius: 9, background: sel.state === "Slow ⚠" ? "#fff8f8" : "var(--color-background-secondary)", border: `0.5px solid ${sel.state === "Slow ⚠" ? "#fecaca" : "var(--color-border-tertiary)"}` }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
            <div>
              <span style={{ fontSize: 13, fontWeight: 700, color: "var(--color-text-primary)" }}>{sel.id}</span>
              <span style={{ fontSize: 11, color: "var(--color-text-tertiary)", marginLeft: 8 }}>
                {selDone}/{sel.posters.length} done · {selDyn !== null ? `${selDyn.toFixed(1)}m/poster (measured)` : `${sel.speed.label} (estimated)`}
              </span>
            </div>
            <button onClick={() => setSelId(null)} style={{ border: "none", background: "transparent", cursor: "pointer", fontSize: 13, color: "var(--color-text-tertiary)" }}>✕</button>
          </div>
          <ProgressBar val={selDone} max={sel.posters.length} color={sel.state === "Slow ⚠" ? NU : sel.type === "EJ" ? "#378ADD" : "#1D9E75"} h={5} />
          {sel.state === "Slow ⚠" && (
            <div style={{ marginTop: 8 }}>
              <div style={{ fontSize: 11, color: "#b91c1c", fontWeight: 600, marginBottom: 6 }}>
                {selMpp.toFixed(1)}m/poster — can finish {selCan} of {selUn}, must offload {selMust}.
                {selDraftN > 0 && ` ${selDraftN} draft${selDraftN > 1 ? "s" : ""} saved.`}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {selUstartN > 0 && <Btn variant="warning" onClick={() => { onRelease(sel.id, "unstarted"); setSelId(null); }} style={{ fontSize: 10, padding: "5px 10px" }}>Release {selUstartN} unstarted</Btn>}
                {selDraftN > 0 && <Btn variant="danger" onClick={() => { onRelease(sel.id, "all"); setSelId(null); }} style={{ fontSize: 10, padding: "5px 10px" }}>Void drafts + release all</Btn>}
                <Btn variant="ghost" onClick={() => { onMarkOffline(sel.id); setSelId(null); }} style={{ fontSize: 10, padding: "5px 10px" }}>Mark offline</Btn>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div style={{ marginTop: 8, fontSize: 10, color: "var(--color-text-tertiary)", textAlign: "center" }}>Click a row to view details and actions</div>
      )}
      {notCheckedIn.length > 0 && (
        <div style={{ marginTop: 10, paddingTop: 8, borderTop: "0.5px solid var(--color-border-tertiary)" }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "var(--color-text-tertiary)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 }}>
            Not checked-in judges · {notCheckedIn.length}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {notCheckedIn.map(j => (
              <span
                key={`nc-${j.id}`}
                style={{
                  fontSize: 10,
                  padding: "2px 7px",
                  borderRadius: 6,
                  background: "var(--color-background-secondary)",
                  color: "var(--color-text-secondary)",
                  border: "0.5px solid var(--color-border-tertiary)",
                }}
              >
                {j.id}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Roster tab ────────────────────────────────────────────────────────────────
function RosterTab({ judges, onActivate }) {
  const [showAllBuffers, setShowAllBuffers] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState({});
  const buffers = judges.filter(j => j.isBuffer);
  const groups = {
    "Needs attention": judges.filter(j => !j.isBuffer && (j.state === "Slow ⚠" || j.offline)),
    "Active":          judges.filter(j => !j.isBuffer && j.checkedIn && !j.offline && j.state !== "Slow ⚠"),
    "Not arrived":     judges.filter(j => !j.isBuffer && !j.checkedIn),
  };
  const BUFFER_PREVIEW = 6;
  const GROUP_PREVIEW = 8;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {Object.entries(groups).map(([grp, list]) => {
        if (!list.length) return null;
        const isAlert = grp === "Needs attention";
        const isExpanded = Boolean(expandedGroups[grp]);
        const visibleList = isExpanded ? list : list.slice(0, GROUP_PREVIEW);
        return (
          <div key={grp}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: isAlert ? "#b45309" : "var(--color-text-tertiary)", marginBottom: 6 }}>{grp} · {list.length}</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr auto auto auto", gap: "3px 12px", alignItems: "center" }}>
              {["Judge","Assigned","Done","Status"].map(h => (
                <span key={h} style={{ fontSize: 9, fontWeight: 600, color: "var(--color-text-tertiary)", textTransform: "uppercase", letterSpacing: "0.05em", textAlign: h !== "Judge" ? "right" : "left" }}>{h}</span>
              ))}
              {visibleList.map(j => {
                const { c, b } = stateColor(j.state);
                const done = (j.completed || []).length || j.scored;
                return [
                  <div key={j.id+"n"} style={{ display: "flex", alignItems: "center", gap: 5, padding: "4px 0", borderTop: "0.5px solid var(--color-border-tertiary)" }}>
                    <span style={{ width: 5, height: 5, borderRadius: "50%", background: j.type === "EJ" ? "#378ADD" : "#1D9E75", flexShrink: 0 }} />
                    <span style={{ fontSize: 12, fontWeight: 700, color: "var(--color-text-primary)" }}>{j.id}</span>
                  </div>,
                  <span key={j.id+"a"} style={{ fontSize: 12, color: "var(--color-text-secondary)", textAlign: "right", borderTop: "0.5px solid var(--color-border-tertiary)", padding: "4px 0" }}>{j.checkedIn ? j.posters.length : "—"}</span>,
                  <span key={j.id+"d"} style={{ fontSize: 12, color: "var(--color-text-secondary)", textAlign: "right", borderTop: "0.5px solid var(--color-border-tertiary)", padding: "4px 0" }}>{j.checkedIn ? done : "—"}</span>,
                  <span key={j.id+"s"} style={{ fontSize: 9, fontWeight: 600, padding: "2px 6px", borderRadius: 9, background: b, color: c, whiteSpace: "nowrap" }}>{j.checkedIn ? j.state : "Not arrived"}</span>,
                ];
              })}
            </div>
            {list.length > GROUP_PREVIEW && (
              <button
                onClick={() => setExpandedGroups(prev => ({ ...prev, [grp]: !isExpanded }))}
                style={{ marginTop: 6, border: "none", background: "transparent", color: "var(--color-text-secondary)", fontSize: 10, cursor: "pointer", padding: 0 }}
              >
                {isExpanded ? "Hide extras" : `Show all (${list.length})`}
              </button>
            )}
          </div>
        );
      })}
      {buffers.length > 0 && (
        <div>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "#6d28d9", marginBottom: 4 }}>Standby (buffer) · {buffers.length}</div>
          <div style={{ fontSize: 10, color: "var(--color-text-tertiary)", marginBottom: 8 }}>Ready to activate — enters Gap Pool queue immediately.</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            {(showAllBuffers ? buffers : buffers.slice(0, BUFFER_PREVIEW)).map(j => (
              <div key={j.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "7px 10px", borderRadius: 8, background: "#f5f3ff", border: "0.5px solid #ddd6fe" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "#5b21b6" }}>{j.id}</span>
                  <span style={{ fontSize: 10, color: "#7c3aed" }}>acct #{j.accountNum} · {j.accountType}</span>
                  {j.checkedIn && <span style={{ fontSize: 9, padding: "1px 6px", borderRadius: 8, background: "#ede9fe", color: "#6d28d9", fontWeight: 600 }}>Checked in</span>}
                </div>
                <Btn variant="ghost" onClick={() => onActivate(j.id)} style={{ fontSize: 10, padding: "4px 10px", border: "1px solid #7c3aed", color: "#6d28d9", background: "#ede9fe" }}>
                  Activate →
                </Btn>
              </div>
            ))}
            {buffers.length > BUFFER_PREVIEW && (
              <button
                onClick={() => setShowAllBuffers(v => !v)}
                style={{ alignSelf: "flex-start", border: "none", background: "transparent", color: "#6d28d9", fontSize: 10, cursor: "pointer", padding: "2px 0" }}
              >
                {showAllBuffers ? "Hide extras" : `Show all (${buffers.length})`}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Log tab ───────────────────────────────────────────────────────────────────
function LogTab({ events }) {
  if (!events.length) return <div style={{ padding: "24px 0", textAlign: "center", fontSize: 12, color: "var(--color-text-tertiary)" }}>Press Play to begin.</div>;
  const warns  = events.filter(e => e.type === "warn");
  const stages = events.filter(e => e.type === "stage");
  const info   = events.filter(e => e.type === "info");
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {warns.length > 0 && (
        <div>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#b91c1c", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 5 }}>Warnings · {warns.length}</div>
          {warns.map((e, i) => (
            <div key={i} style={{ display: "flex", gap: 8, padding: "5px 8px", borderRadius: 6, background: "#fef2f2", borderLeft: `2px solid ${NU}`, marginBottom: 2 }}>
              <span style={{ fontSize: 9, color: "var(--color-text-tertiary)", flexShrink: 0 }}>{e.t}m</span>
              <span style={{ fontSize: 11, color: "#b91c1c" }}>{e.msg}</span>
            </div>
          ))}
        </div>
      )}
      {stages.length > 0 && (
        <div>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#15803d", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 5 }}>Stage events · {stages.length}</div>
          {stages.map((e, i) => (
            <div key={i} style={{ display: "flex", gap: 8, padding: "5px 8px", borderRadius: 6, background: "#f0fdf4", borderLeft: "2px solid #16a34a", marginBottom: 2 }}>
              <span style={{ fontSize: 9, color: "var(--color-text-tertiary)", flexShrink: 0 }}>{e.t}m</span>
              <span style={{ fontSize: 11, color: "#15803d" }}>{e.msg}</span>
            </div>
          ))}
        </div>
      )}
      <div>
        <div style={{ fontSize: 10, fontWeight: 700, color: "var(--color-text-tertiary)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 5 }}>Check-ins · {info.length}</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {info.slice(0, 40).map((e, i) => (
            <span key={i} style={{ fontSize: 10, padding: "2px 7px", borderRadius: 5, background: "var(--color-background-secondary)", color: "var(--color-text-tertiary)" }}>
              {e.msg.replace(" checked in", "")} <span style={{ opacity: 0.5 }}>{e.t}m</span>
            </span>
          ))}
          {info.length > 40 && <span style={{ fontSize: 10, color: "var(--color-text-tertiary)" }}>+{info.length - 40}</span>}
        </div>
      </div>
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────────
export function PosterFairSimulator({ backendPosterCount }) {
  const backendPosterTotal =
    Number.isFinite(backendPosterCount) && backendPosterCount > 0
      ? Math.round(backendPosterCount)
      : null;
  const [cfg, setCfg]             = useState({ ...DEFAULT_CFG });
  const [draftCfg, setDraftCfg]   = useState({ ...DEFAULT_CFG });
  const [cfgDirty, setCfgDirty]   = useState(false);
  const [useBackendPosterTotal, setUseBackendPosterTotal] = useState(Boolean(backendPosterTotal));
  const [time, setTime]           = useState(0);
  const [running, setRunning]     = useState(false);
  const [speed, setSpeed]         = useState(1);
  const [stage, setStage]         = useState(1);
  const [stageFlash, setStageFlash]     = useState(false);
  const [stageSuggest, setStageSuggest] = useState(false);
  const [judges, setJudges]       = useState(() => initJudges(DEFAULT_CFG));
  const [posters, setPosters]     = useState(() => initPosters(DEFAULT_CFG.totalPosters));
  const [events, setEvents]       = useState([]);
  const [hovered, setHovered]     = useState(null);
  const [offlineIds, setOfflineIds]   = useState([]);
  const [slowOverride, setSlowOverride] = useState(false);
  const [showIssues, setShowIssues]     = useState(false);
  const [degraded, setDegraded]   = useState(false);
  const [gapPoolSize, setGapPoolSize]   = useState(0);
  const [newMaxLoad, setNewMaxLoad]     = useState(null);
  const [degradeInfo, setDegradeInfo]   = useState(null);

  const ref = useRef({
    judges: initJudges(DEFAULT_CFG),
    posters: initPosters(DEFAULT_CFG.totalPosters),
    gapPool: [], time: 0, stage: 1, log: [], degraded: false,
  });

  const updateDraft = (k, v) => {
    const n = { ...draftCfg, [k]: v };
    setDraftCfg(n);
    if (k === "totalPosters" && !useBackendPosterTotal) {
      setCfg({ ...n });
      setCfgDirty(false);
      doReset(n);
      return;
    }
    setCfgDirty(JSON.stringify(n) !== JSON.stringify(cfg));
  };

  useEffect(() => {
    if (!backendPosterTotal || !useBackendPosterTotal) return;
    if (cfg.totalPosters === backendPosterTotal && draftCfg.totalPosters === backendPosterTotal) return;
    const nextCfg = { ...cfg, totalPosters: backendPosterTotal };
    const nextDraft = { ...draftCfg, totalPosters: backendPosterTotal };
    setCfg(nextCfg);
    setDraftCfg(nextDraft);
    setCfgDirty(JSON.stringify(nextDraft) !== JSON.stringify(nextCfg));
    doReset(nextCfg);
  }, [backendPosterTotal, useBackendPosterTotal]);

  const log = useCallback((msg, type) => {
    type = type || "info";
    const e = { msg, type, t: ref.current.time };
    ref.current.log = [e, ...ref.current.log.slice(0, 99)];
    setEvents([...ref.current.log]);
  }, []);

  const assignSlot = useCallback((jid, pid) => {
    const { judges, posters } = ref.current;
    const j = judges.find(x => x.id === jid);
    const p = posters.find(x => x.id === pid);
    if (!j || !p || j.posters.includes(pid) || p.assignedJudges.includes(jid)) return false;
    const cap = newMaxLoad && j.type === "EJ" ? newMaxLoad : j.maxLoad;
    if (j.posters.length >= cap) return false;
    j.posters.push(pid); p.assignedJudges.push(jid);
    if (j.type === "EJ") p.ejCount++; else p.sjCount++;
    j.state = "Assigned";
    return true;
  }, [newMaxLoad]);

  const unassignSlot = useCallback((jid, pid) => {
    const { judges, posters } = ref.current;
    const j = judges.find(x => x.id === jid);
    const p = posters.find(x => x.id === pid);
    if (!j || !p) return;
    j.posters = j.posters.filter(x => x !== pid);
    p.assignedJudges = p.assignedJudges.filter(x => x !== jid);
    if (j.type === "EJ") p.ejCount = Math.max(0, p.ejCount - 1);
    else p.sjCount = Math.max(0, p.sjCount - 1);
    if (!j.posters.length) j.state = "Waiting";
  }, []);

  const pushToGapPool = useCallback((posterId, slotType, originalJudgeId, reason) => {
    ref.current.gapPool.push({ posterId, slotType, originalJudgeId, reason, createdAt: ref.current.time });
  }, []);

  const runS1 = useCallback(() => {
    const { judges, posters } = ref.current;
    judges.forEach(j => {
      if (!j.checkedIn || j.offline || j.stage1Done || j.isBuffer) return;
      if (j.type === "SJ") {
        const sorted = [...posters].filter(p => p.sjCount < TARGET_SJ && !p.assignedJudges.includes(j.id)).sort((a, b) => a.sjCount - b.sjCount);
        for (const p of sorted) { if (j.posters.length >= j.initialTasks) break; assignSlot(j.id, p.id); }
        if (j.posters.length >= j.initialTasks) j.stage1Done = true;
        return;
      }
      const group = Math.floor((j.accountNum - 1) / 3);
      const size = Math.ceil(posters.length / 7);
      const slice = posters.slice(group * size, Math.min((group + 1) * size, posters.length));
      for (const p of slice) {
        if (j.posters.length >= j.initialTasks) break;
        if (p.ejCount < TARGET_EJ && !p.assignedJudges.includes(j.id)) assignSlot(j.id, p.id);
      }
      if (j.posters.length >= j.initialTasks) j.stage1Done = true;
    });
  }, [assignSlot]);

  const runGapFilling = useCallback(() => {
    const s = ref.current;
    if (!s.gapPool.length) return;
    const cap = newMaxLoad || Math.max(...s.judges.map(j => j.maxLoad));
    const eligible = s.judges
      .filter(j => j.checkedIn && !j.offline && !j.isBuffer && j.posters.length < cap)
      .sort((a, b) => {
        const aDone = (a.completed || []).length, bDone = (b.completed || []).length;
        const aActive = a.posters.length - aDone, bActive = b.posters.length - bDone;
        const aFin = aDone === a.posters.length && a.posters.length > 0;
        const bFin = bDone === b.posters.length && b.posters.length > 0;
        if (aFin && !bFin) return -1;
        if (bFin && !aFin) return 1;
        if (aActive < 2 && bActive >= 2) return -1;
        if (bActive < 2 && aActive >= 2) return 1;
        return a.posters.length - b.posters.length;
      });
    for (const j of eligible.slice(0, 3)) {
      if (!s.gapPool.length) break;
      const idx = s.gapPool.findIndex(slot => slot.slotType === (j.type === "EJ" ? "external" : "student") && !j.posters.includes(slot.posterId));
      if (idx === -1) continue;
      assignSlot(j.id, s.gapPool.splice(idx, 1)[0].posterId);
    }
    setGapPoolSize(s.gapPool.length);
  }, [assignSlot, newMaxLoad]);

  const triggerStage2 = useCallback(() => {
    const s = ref.current;
    const ci = s.judges.filter(j => j.type === "EJ" && !j.isBuffer && j.checkedIn && !j.offline).length;
    const nml = Math.ceil(cfg.totalPosters * TARGET_EJ / Math.max(ci, 1));
    setNewMaxLoad(nml);
    if (ci * nml < cfg.totalPosters * TARGET_EJ) setDegradeInfo({ checkedIn: ci, nml });
    s.posters.forEach(p => {
      for (let i = 0; i < TARGET_EJ - p.ejCount; i++) pushToGapPool(p.id, "external", null, "phase2_trigger");
      for (let i = 0; i < TARGET_SJ - p.sjCount; i++) pushToGapPool(p.id, "student", null, "phase2_trigger");
    });
    s.gapPool.sort((a, b) => {
      const pa = s.posters.find(p => p.id === a.posterId);
      const pb = s.posters.find(p => p.id === b.posterId);
      return (pa.ejCount + pa.sjCount) - (pb.ejCount + pb.sjCount);
    });
    // Buffer judges stay on Standby — NOT auto-activated
    s.stage = 2;
    setStage(2); setGapPoolSize(s.gapPool.length); setStageFlash(true); setStageSuggest(false);
    log(`Stage 2 — ${s.gapPool.length} slots in Gap Pool, max load: ${nml}`, "stage");
    setTimeout(() => setStageFlash(false), 3000);
  }, [cfg.totalPosters, log, pushToGapPool]);

  const applyDegrade = () => {
    const s = ref.current; s.degraded = true; setDegraded(true); setDegradeInfo(null);
    s.posters.forEach(p => {
      for (let i = 0; i < Math.max(0, MIN_EJ - p.ejCount); i++) pushToGapPool(p.id, "external", null, "degrade");
      for (let i = 0; i < Math.max(0, TARGET_SJ - p.sjCount); i++) pushToGapPool(p.id, "student", null, "degrade");
    });
    setGapPoolSize(s.gapPool.length);
    log(`Degraded to 2e2s — ${s.gapPool.length} slots`, "warn");
  };

  const runScoring = useCallback(() => {
    const { judges, time } = ref.current;
    judges.forEach(j => {
      if (!j.checkedIn || j.offline || !j.posters.length || j.isBuffer) return;
      if (!j.completed) j.completed = [];
      const elapsed = j.checkinTime !== null ? time - j.checkinTime : 0;
      const mpp = slowOverride ? 30 : (j.speed.label === "Fast" ? 8 : j.speed.label === "Normal" ? 15 : 25);
      const expectedDone = Math.min(j.posters.length, Math.floor(elapsed / mpp));
      while (j.completed.length < expectedDone) {
        j.completed.push(j.posters[j.completed.length]);
      }
      j.scored = j.completed.length;
    });
  }, [slowOverride]);

  const checkFeasibility = useCallback(() => {
    const { judges, time } = ref.current;
    judges.forEach(j => {
      if (j.alertedSlow || !j.checkedIn || j.offline || !j.posters.length || j.isBuffer) return;
      if (feasibilityCheck(j, time)) {
        j.alertedSlow = true; j.state = "Slow ⚠";
        log(`${j.id} at risk — cannot finish at current pace`, "warn");
      }
    });
  }, [log]);

  const checkStageSuggest = useCallback(() => {
    const s = ref.current;
    if (s.stage !== 1 || stageSuggest) return;
    const ci = s.judges.filter(j => j.type === "EJ" && !j.isBuffer && j.checkedIn && !j.offline).length;
    const rate = ci / Math.max(cfg.confirmedEJ || 1, 1);
    const s1Done = s.judges.filter(j => j.checkedIn && !j.isBuffer && j.stage1Done).length;
    if (rate >= 0.8 || s1Done / Math.max(ci, 1) >= 0.9) setStageSuggest(true);
  }, [cfg.confirmedEJ, stageSuggest]);

  useEffect(() => {
    if (!running) return;
    const tick = setInterval(() => {
      const s = ref.current;
      if (s.time >= EVENT_DURATION) { setRunning(false); return; }
      s.time = Math.min(s.time + 1, EVENT_DURATION);
      s.judges.forEach(j => {
        if (!j.checkedIn && j.arrivalTime <= s.time) {
          j.checkedIn = true;
          j.checkinTime = s.time;
          j.completed = j.completed || [];
          if (j.isBuffer) {
            j.state = "Standby";
          } else {
            log(`${j.id} checked in`);
          }
        }
      });
      if (s.stage === 1) runS1(); else runGapFilling();
      runScoring(); checkFeasibility(); checkStageSuggest();
      setTime(s.time); setPosters([...s.posters]); setJudges([...s.judges]);
    }, 1000 / speed);
    return () => clearInterval(tick);
  }, [running, speed, runS1, runGapFilling, runScoring, checkFeasibility, checkStageSuggest, log]);

  const activateBuffer = (jid) => {
    const s = ref.current;
    const j = s.judges.find(x => x.id === jid);
    if (!j || !j.isBuffer) return;
    j.isBuffer = false; j.state = "Waiting";
    if (!j.checkedIn) { j.checkedIn = true; j.checkinTime = s.time; j.completed = []; }
    log(`${j.id} activated — now eligible for Gap Pool`, "stage");
    setJudges([...s.judges]);
  };

  const releaseToGapPool = (jid, mode) => {
    const s = ref.current;
    const j = s.judges.find(x => x.id === jid);
    if (!j) return;
    const dSet = new Set(j.draft || []);
    const unscored = j.posters.filter(pid => !(j.completed || []).includes(pid));
    const toR = mode === "unstarted" ? unscored.filter(p => !dSet.has(p)) : unscored;
    if (mode === "all") toR.forEach(pid => { j.draft = (j.draft || []).filter(x => x !== pid); });
    toR.forEach(pid => { unassignSlot(j.id, pid); pushToGapPool(pid, j.type === "EJ" ? "external" : "student", j.id, "released"); });
    j.alertedSlow = false; j.state = j.posters.length > 0 ? "Assigned" : "Waiting";
    setGapPoolSize(s.gapPool.length);
    log(`${j.id} released ${toR.length} poster${toR.length > 1 ? "s" : ""} → Gap Pool`, "stage");
    setJudges([...s.judges]); setPosters([...s.posters]);
  };

  const markOffline = (jid) => {
    const s = ref.current;
    const j = s.judges.find(x => x.id === jid);
    if (!j) return;
    const dSet = new Set(j.draft || []);
    const unstarted = j.posters.filter(pid => !(j.completed || []).includes(pid) && !dSet.has(pid));
    unstarted.forEach(pid => { unassignSlot(j.id, pid); pushToGapPool(pid, j.type === "EJ" ? "external" : "student", j.id, "judge_left"); });
    j.offline = true; j.state = "Offline";
    setOfflineIds(p => [...new Set([...p, jid])]);
    setGapPoolSize(s.gapPool.length);
    log(`${j.id} offline — ${unstarted.length} unstarted → Gap Pool`, "warn");
    setJudges([...s.judges]); setPosters([...s.posters]);
  };

  const applyIssue = (id) => {
    const s = ref.current; setShowIssues(false);
    if (id === "offline3" || id === "offline1") {
      const n = id === "offline3" ? 3 : 1;
      const sample = s.judges.filter(j => j.checkedIn && !j.offline && !j.isBuffer && j.posters.length > 0).sort(() => Math.random() - 0.5).slice(0, n);
      sample.forEach(j => {
        j.offline = true; j.state = "Offline";
        j.posters.filter(pid => !(j.completed || []).includes(pid)).forEach(pid => {
          unassignSlot(j.id, pid); pushToGapPool(pid, j.type === "EJ" ? "external" : "student", j.id, "issue");
        });
      });
      setOfflineIds(p => [...new Set([...p, ...sample.map(j => j.id)])]);
      setGapPoolSize(s.gapPool.length);
      log(`${sample.map(j => j.id).join(", ")} offline → Gap Pool`, "warn");
    } else if (id === "slow_wave") {
      setSlowOverride(true);
      log("Speed crisis — all judges slowed for 20 min", "warn");
      setTimeout(() => { setSlowOverride(false); log("Speed crisis resolved", "stage"); }, 20000 / speed);
    } else if (id === "late_surge") {
      const ol = s.judges.filter(j => j.checkedIn && !j.offline && !j.isBuffer && !j.posters.length).slice(0, 5);
      ol.forEach(j => { j.checkedIn = false; j.checkinTime = null; j.arrivalTime = s.time + Math.floor(Math.random() * 20) + 5; j.stage1Done = false; });
      log(`Re-queued as late: ${ol.map(j => j.id).join(", ")}`, "warn");
    } else if (id === "poster_skip") {
      const under = s.posters.filter(p => p.ejCount + p.sjCount > 0).sort(() => Math.random() - 0.5).slice(0, 10);
      under.forEach(p => {
        [...p.assignedJudges].forEach(jid => unassignSlot(jid, p.id));
        pushToGapPool(p.id, "external", null, "issue");
        pushToGapPool(p.id, "external", null, "issue");
        pushToGapPool(p.id, "student",  null, "issue");
      });
      setGapPoolSize(s.gapPool.length);
      log("10 posters cleared → Gap Pool", "warn");
    }
    setJudges([...s.judges]); setPosters([...s.posters]);
  };

  const restoreJudges = () => {
    ref.current.judges.filter(j => offlineIds.includes(j.id)).forEach(j => { j.offline = false; j.state = j.posters.length ? "Assigned" : "Waiting"; });
    log(`Restored: ${offlineIds.join(", ")}`, "stage");
    setOfflineIds([]); setJudges([...ref.current.judges]);
  };

  const doReset = (c) => {
    c = c || cfg;
    const j = initJudges(c), p = initPosters(c.totalPosters);
    ref.current = { judges: j, posters: p, gapPool: [], time: 0, stage: 1, log: [], degraded: false };
    setTime(0); setJudges(j); setPosters(p); setStage(1);
    setRunning(false); setEvents([]); setOfflineIds([]); setSlowOverride(false);
    setDegraded(false); setGapPoolSize(0); setNewMaxLoad(null);
    setDegradeInfo(null); setShowIssues(false); setStageFlash(false); setStageSuggest(false);
  };

  const applyConfig = () => { setCfg({ ...draftCfg }); setCfgDirty(false); doReset(draftCfg); };

  const { initialTasks, maxLoad } = deriveConfig(cfg);
  const safeInit = isFinite(initialTasks) ? initialTasks : "—";
  const safeMax  = isFinite(maxLoad) ? maxLoad : "—";
  const ejTarget    = degraded ? MIN_EJ : TARGET_EJ;
  const done        = posters.filter(p => p.ejCount >= ejTarget && p.sjCount >= TARGET_SJ).length;
  const ciEJ        = judges.filter(j => j.type === "EJ" && !j.isBuffer && j.checkedIn && !j.offline).length;
  const slowCount   = judges.filter(j => j.state === "Slow ⚠").length;
  const offCount    = judges.filter(j => j.offline).length;
  const coverage    = calcCoverage(posters, degraded);
  const arrivalRate = Math.round((ciEJ / Math.max(cfg.confirmedEJ || 1, 1)) * 100);
  const standbyBufs = judges.filter(j => j.isBuffer && j.checkedIn);
  const hasStatus   = offCount > 0 || slowCount > 0 || slowOverride || stageFlash || degradeInfo || stageSuggest || (stage === 2 && standbyBufs.length > 0);
  const totalTargetPerPoster = ejTarget + TARGET_SJ;
  const getPosterSubmittedCount = (posterId) =>
    judges.reduce((acc, j) => acc + ((j.completed || []).includes(posterId) ? 1 : 0), 0);
  const getPosterPendingJudgeIds = (poster) => {
    const submitted = new Set(
      judges.filter(j => (j.completed || []).includes(poster.id)).map(j => j.id)
    );
    return (poster.assignedJudges || []).filter(jid => !submitted.has(jid));
  };

  return (
    <div
      className="hci-poster-fair-dashboard"
      style={{ fontFamily: 'var(--font-sans)', background: 'var(--color-background-tertiary)', minHeight: '100vh', boxSizing: 'border-box' }}
    >

      {/* ── Control bar ── */}
      <div style={{ background: "var(--color-background-primary)", borderBottom: "0.5px solid var(--color-border-tertiary)", padding: "0 20px", position: "sticky", top: 0, zIndex: 20 }}>
        <div style={{ display: "flex", alignItems: "center", height: 52, gap: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, paddingRight: 20, borderRight: "0.5px solid var(--color-border-tertiary)", marginRight: 16, flexShrink: 0 }}>
            <div style={{ width: 3, height: 28, background: NU, borderRadius: 2 }} />
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: "var(--color-text-primary)", letterSpacing: "-0.01em" }}>Poster Fair</div>
              <div style={{ fontSize: 9, color: "var(--color-text-tertiary)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Assignment Simulator</div>
            </div>
          </div>
          <Btn variant={running ? "danger" : "primary"} onClick={() => setRunning(r => !r)} style={{ minWidth: 80, marginRight: 8 }}>
            {running ? "⏸  Pause" : "▶  Play"}
          </Btn>
          <div style={{ display: "flex", background: "var(--color-background-secondary)", border: "0.5px solid var(--color-border-tertiary)", borderRadius: 8, padding: 3, gap: 2, marginRight: 16 }}>
            {[1, 5, 10].map(s => (
              <Btn key={s} variant="seg" active={speed === s} onClick={() => setSpeed(s)} style={{ padding: "4px 12px", borderRadius: 5, fontSize: 11 }}>{s}×</Btn>
            ))}
          </div>
          <div style={{ width: "0.5px", height: 24, background: "var(--color-border-tertiary)", marginRight: 16 }} />
          <Btn variant="ghost" disabled={stage === 2} onClick={triggerStage2}
            style={{ fontSize: 11, marginRight: 8, color: stageSuggest ? "#15803d" : "var(--color-text-secondary)", border: stageSuggest ? "0.5px solid #16a34a" : "0.5px solid var(--color-border-secondary)" }}>
            {stage === 1 ? "Trigger Stage 2 →" : "Stage 2 active"}
          </Btn>
          <div style={{ position: "relative", marginRight: 8 }}>
            <Btn variant="warning" onClick={() => setShowIssues(v => !v)} style={{ fontSize: 11 }}>⚠ Simulate issue</Btn>
            {showIssues && (
              <div style={{ position: "absolute", top: "calc(100% + 6px)", left: 0, background: "var(--color-background-primary)", border: "1px solid var(--color-border-secondary)", borderRadius: 10, padding: 8, zIndex: 30, minWidth: 260, boxShadow: "0 6px 24px rgba(0,0,0,0.12)" }}>
                {ISSUE_TYPES.map(it => (
                  <button key={it.id} onClick={() => applyIssue(it.id)} style={{ width: "100%", padding: "9px 12px", borderRadius: 7, border: "none", background: "transparent", cursor: "pointer", textAlign: "left", display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: "var(--color-text-primary)" }}>{it.label}</span>
                    <span style={{ fontSize: 11, color: "var(--color-text-secondary)" }}>{it.desc}</span>
                  </button>
                ))}
                <div style={{ borderTop: "0.5px solid var(--color-border-tertiary)", marginTop: 4, paddingTop: 4 }}>
                  <button onClick={() => setShowIssues(false)} style={{ width: "100%", padding: "7px 10px", borderRadius: 6, border: "none", background: "transparent", color: "var(--color-text-tertiary)", cursor: "pointer", fontSize: 11 }}>Cancel</button>
                </div>
              </div>
            )}
          </div>
          <Btn variant="ghost" onClick={() => doReset()} style={{ fontSize: 12, fontWeight: 700, color: NU, border: `1px solid ${NU}` }}>↺ Reset</Btn>
          <div style={{ flex: 1 }} />
          <div style={{ display: "flex", gap: 20, alignItems: "center", paddingLeft: 16, borderLeft: "0.5px solid var(--color-border-tertiary)" }}>
            <StatPill label="Stage"    value={stage} accent={stage === 2 ? "#16a34a" : NU} />
            <StatPill label="Coverage" value={`${coverage}%`} accent={parseFloat(coverage) < 80 ? NU : parseFloat(coverage) < 95 ? "#b45309" : "#16a34a"} />
            <StatPill label="Complete" value={`${done}/${cfg.totalPosters}`} accent="#16a34a" />
            <StatPill label={stage === 2 ? "Gap Pool" : "At Risk"} value={stage === 2 ? gapPoolSize : slowCount} accent={slowCount > 0 && stage < 2 ? "#b45309" : gapPoolSize > 0 && stage === 2 ? "#2563eb" : undefined} />
          </div>
        </div>
      </div>

      {/* ── Time bar ── */}
      <TimeBar time={time} stage={stage} />

      {/* ── Config bar ── */}
      <div style={{ background: "var(--color-background-primary)", borderBottom: "0.5px solid var(--color-border-tertiary)", padding: "12px 20px", display: "flex", alignItems: "flex-end", gap: 20, flexWrap: "wrap" }}>
        <NumStepper
          label="Total Posters"
          hint={
            useBackendPosterTotal
              ? `synced from backend${backendPosterTotal ? `: ${backendPosterTotal}` : ""}`
              : "manual debug count (applies instantly)"
          }
          value={draftCfg.totalPosters || 70}
          min={10}
          max={200}
          step={10}
          onChange={v => {
            if (useBackendPosterTotal) return;
            updateDraft("totalPosters", v);
          }}
        />
        <NumStepper label="Confirmed EJ"   hint={`${safeInit} tasks · max ${safeMax}`} value={draftCfg.confirmedEJ || 21} min={3} max={80} step={1} onChange={v => updateDraft("confirmedEJ", v)} />
        <NumStepper label="EJ Pool"        hint="incl. buffer (≥ confirmed)" value={draftCfg.ejPoolSize || 30}   min={draftCfg.confirmedEJ || 3} max={80} step={1} onChange={v => updateDraft("ejPoolSize", v)} />
        <NumStepper label="Confirmed SJ"   hint="student judges"             value={draftCfg.confirmedSJ || 20}  min={2} max={60} step={1} onChange={v => updateDraft("confirmedSJ", v)} />
        <NumStepper label="SJ Pool"        hint="incl. buffer (≥ confirmed)" value={draftCfg.sjPoolSize || 25}   min={draftCfg.confirmedSJ || 2} max={60} step={1} onChange={v => updateDraft("sjPoolSize", v)} />
        <NumStepper label="Late Arrival %" hint="arrive after trigger"       value={draftCfg.latePct || 20}      min={0} max={80} step={5} onChange={v => updateDraft("latePct", v)} />
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginLeft: "auto" }}>
          <Btn
            variant="ghost"
            onClick={() => {
              if (useBackendPosterTotal) return;
              setUseBackendPosterTotal(true);
            }}
            disabled={useBackendPosterTotal || !backendPosterTotal}
            style={{ fontSize: 11, padding: "5px 10px" }}
          >
            Use backend poster count
          </Btn>
          <Btn
            variant="ghost"
            onClick={() => setUseBackendPosterTotal(false)}
            disabled={!useBackendPosterTotal}
            style={{ fontSize: 11, padding: "5px 10px" }}
          >
            Manual debug mode
          </Btn>
          {cfgDirty && <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 10, background: "#fffbeb", border: "0.5px solid #fde68a", color: "#92400e", fontWeight: 600 }}>Unsaved</span>}
          <Btn variant="ghost" disabled={!cfgDirty} onClick={() => { setDraftCfg({ ...cfg }); setCfgDirty(false); }}>Discard</Btn>
          <Btn variant={cfgDirty ? "primary" : "ghost"} disabled={!cfgDirty} onClick={applyConfig}>Apply & Reset</Btn>
        </div>
      </div>

      {/* ── Status bar ── */}
      {hasStatus && (
        <div style={{ background: "#fffbeb", borderBottom: "0.5px solid #fde68a", padding: "8px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12, flexWrap: "wrap" }}>
            {stageSuggest && stage === 1 && <span style={{ color: "#15803d", fontWeight: 600 }}>Arrival rate {arrivalRate}% — suggest Stage 2</span>}
            {stage === 2 && standbyBufs.length > 0 && <span style={{ color: "#6d28d9", fontWeight: 600 }}>{standbyBufs.length} buffer{standbyBufs.length > 1 ? "s" : ""} on standby</span>}
            {offCount > 0 && <span style={{ color: "#b91c1c", fontWeight: 600 }}>{offCount} offline</span>}
            {slowCount > 0 && <span style={{ color: "#b45309", fontWeight: 600 }}>{slowCount} at risk</span>}
            {slowOverride && <span style={{ color: "#92400e", fontWeight: 600 }}>Speed crisis active</span>}
            {stageFlash && <span style={{ color: "#15803d", fontWeight: 600 }}>Stage 2 activated</span>}
            {degradeInfo && <span style={{ color: "#b91c1c", fontWeight: 600 }}>Coverage insufficient ({degradeInfo.checkedIn * degradeInfo.nml} / {cfg.totalPosters * TARGET_EJ} needed)</span>}
          </div>
          <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
            {stageSuggest && stage === 1 && <Btn variant="success" onClick={triggerStage2} style={{ fontSize: 11, padding: "5px 12px" }}>Trigger now</Btn>}
            {offlineIds.length > 0 && <Btn variant="danger" onClick={restoreJudges} style={{ fontSize: 11, padding: "5px 12px" }}>Restore {offlineIds.length}</Btn>}
            {degradeInfo && <Btn variant="ghost" onClick={() => setDegradeInfo(null)} style={{ fontSize: 11, padding: "5px 12px" }}>Keep 3e2s</Btn>}
            {degradeInfo && <Btn variant="primary" onClick={applyDegrade} style={{ fontSize: 11, padding: "5px 12px" }}>Downgrade to 2e2s</Btn>}
          </div>
        </div>
      )}

      {/* ── Main content: 4 blocks visible in one screen ── */}
      <div style={{ display: "grid", gridTemplateColumns: "1.7fr 0.85fr 0.85fr", gap: 12, alignItems: "start" }}>

        {/* LEFT: Heatmap */}
        <div style={{ padding: 20, overflowY: "auto" }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 12 }}>
            <div>
              <h2 style={{ fontSize: 15, fontWeight: 700, color: "var(--color-text-primary)", margin: "0 0 4px" }}>Poster progress heatmaps</h2>
              <span style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>
                {cfg.totalPosters} posters · target {ejTarget}e{TARGET_SJ}s
                {degraded && <span style={{ marginLeft: 8, fontSize: 10, padding: "1px 7px", borderRadius: 10, background: "#fef2f2", color: "#b91c1c", fontWeight: 600 }}>Degraded 2e2s</span>}
              </span>
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              {[["#dc2626","Not done"],["#16a34a","Done"]].map(([c,l]) => (
                <span key={l} style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 10, color: "var(--color-text-secondary)" }}>
                  <span style={{ width: 9, height: 9, borderRadius: 2, background: c, display: "inline-block" }} />{l}
                </span>
              ))}
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 10, marginBottom: 14 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--color-text-secondary)", marginBottom: 6 }}>Assignment completion</div>
              <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(12, cfg.totalPosters)}, minmax(0, 1fr))`, gap: 3 }}>
                {posters.map(p => {
                  const assignedCount = p.assignedJudges.length;
                  const assignedDone = assignedCount >= totalTargetPerPoster;
                  return (
                    <div
                      key={`a-${p.id}`}
                      onMouseEnter={() => setHovered(p)}
                      onMouseLeave={() => setHovered(null)}
                      style={{
                        background: assignedDone ? "#16a34a" : "#dc2626",
                        borderRadius: 4,
                        height: 26,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "rgba(255,255,255,0.96)",
                        fontSize: 12,
                        fontWeight: 800,
                        outline: hovered && hovered.id === p.id ? "2px solid var(--color-text-primary)" : "none",
                      }}
                    >
                      {p.id}
                    </div>
                  );
                })}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--color-text-secondary)", marginBottom: 6 }}>Scoring completion</div>
              <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(12, cfg.totalPosters)}, minmax(0, 1fr))`, gap: 3 }}>
                {posters.map(p => {
                  const submittedCount = getPosterSubmittedCount(p.id);
                  const submittedDone = submittedCount >= totalTargetPerPoster;
                  return (
                    <div
                      key={`s-${p.id}`}
                      onMouseEnter={() => setHovered(p)}
                      onMouseLeave={() => setHovered(null)}
                      style={{
                        background: submittedDone ? "#16a34a" : "#dc2626",
                        borderRadius: 4,
                        height: 26,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "rgba(255,255,255,0.96)",
                        fontSize: 12,
                        fontWeight: 800,
                        outline: hovered && hovered.id === p.id ? "2px solid var(--color-text-primary)" : "none",
                      }}
                    >
                      {p.id}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <div style={{ padding: "10px 14px", background: "var(--color-background-secondary)", borderRadius: 8, fontSize: 12, minHeight: 38, marginBottom: 20 }}>
            {hovered ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 700 }}>Poster {hovered.id}</span>
                </div>
                <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                  <span>
                    Assignment: EJ{" "}
                    <b style={{ color: hovered.ejCount >= ejTarget ? "#16a34a" : NU }}>
                      {hovered.ejCount}/{ejTarget}
                    </b>{" "}
                    · SJ{" "}
                    <b style={{ color: hovered.sjCount >= TARGET_SJ ? "#16a34a" : NU }}>
                      {hovered.sjCount}/{TARGET_SJ}
                    </b>{" "}
                    · Total{" "}
                    <b style={{ color: hovered.assignedJudges.length >= totalTargetPerPoster ? "#16a34a" : NU }}>
                      {hovered.assignedJudges.length}/{totalTargetPerPoster}
                    </b>
                  </span>
                </div>
                <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                  <span>
                    Scoring: submitted{" "}
                    <b style={{ color: getPosterSubmittedCount(hovered.id) >= totalTargetPerPoster ? "#16a34a" : NU }}>
                      {getPosterSubmittedCount(hovered.id)}/{totalTargetPerPoster}
                    </b>
                  </span>
                  <span style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>
                    assigned judges: {hovered.assignedJudges.length ? hovered.assignedJudges.join(", ") : "none"}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: "var(--color-text-secondary)" }}>
                  Pending scoring judges (assigned but not submitted yet):{" "}
                  {getPosterPendingJudgeIds(hovered).length ? getPosterPendingJudgeIds(hovered).join(", ") : "none"}
                </div>
              </div>
            ) : (
              <span style={{ color: "var(--color-text-tertiary)" }}>Hover a poster to inspect</span>
            )}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
            {[
              { label: "EJ coverage", val: posters.reduce((a, p) => a + Math.min(p.ejCount, ejTarget), 0), max: cfg.totalPosters * ejTarget, color: NU },
              { label: "SJ coverage", val: posters.reduce((a, p) => a + Math.min(p.sjCount, TARGET_SJ), 0), max: cfg.totalPosters * TARGET_SJ, color: "#2563eb" },
              { label: "Complete",    val: done, max: cfg.totalPosters, color: "#16a34a" },
            ].map(m => (
              <div key={m.label}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
                  <span style={{ fontSize: 11, fontWeight: 600, color: "var(--color-text-secondary)" }}>{m.label}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: m.color }}>{m.val}<span style={{ fontSize: 10, fontWeight: 400, color: "var(--color-text-tertiary)" }}>/{m.max}</span></span>
                </div>
                <ProgressBar val={m.val} max={m.max} color={m.color} h={6} />
              </div>
            ))}
          </div>
        </div>

        {/* RIGHT-1: Speed */}
        <div style={{ background: "var(--color-background-primary)", border: "0.5px solid var(--color-border-tertiary)", borderRadius: 10, padding: 10, maxHeight: 560, overflowY: "auto" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--color-text-primary)" }}>Speed</div>
            {slowCount > 0 ? <span style={{ fontSize: 10, fontWeight: 700, padding: "1px 6px", borderRadius: 8, background: "#b45309", color: "#fff" }}>{slowCount}</span> : null}
          </div>
          <SpeedTab judges={judges} time={time} onRelease={releaseToGapPool} onMarkOffline={markOffline} />
        </div>

        {/* RIGHT-2: Status */}
        <div style={{ background: "var(--color-background-primary)", border: "0.5px solid var(--color-border-tertiary)", borderRadius: 10, padding: 10, maxHeight: 560, overflowY: "auto" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--color-text-primary)" }}>Judge Status</div>
            {standbyBufs.length > 0 && stage === 2 ? <span style={{ fontSize: 10, fontWeight: 700, padding: "1px 6px", borderRadius: 8, background: "#6d28d9", color: "#fff" }}>{standbyBufs.length}</span> : null}
          </div>
          <RosterTab judges={judges} onActivate={activateBuffer} />
        </div>
      </div>
    </div>
  );
}
