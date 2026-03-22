/** Public asset (see `frontend/public/nu-monogram-n.png`). */
const MONOGRAM_SRC = '/nu-monogram-n.png';

/** Black event strip: NU monogram + white title. First row inside IonHeader. */
export const EventBrandToolbar = () => (
  <div className="hci-event-brand-banner" role="banner">
    <div className="hci-event-brand-inner">
      <img
        className="hci-event-brand-logo"
        src={MONOGRAM_SRC}
        alt=""
        width={44}
        height={44}
        decoding="async"
        aria-hidden
      />
      <span className="hci-event-brand-text">Students Research Showcase Spring 26</span>
    </div>
  </div>
);
