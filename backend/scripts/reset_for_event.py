#!/usr/bin/env python3
"""
Event reset script: clears all event data, then seeds 45 external judges + 56 posters.

Keeps: organizer accounts (users with role=organizer, organizer_users rows)
Clears: all judges, posters, evaluations, assignments, gap_pool, poster_scores, messages

Run from backend/ with venv activated:
    python scripts/reset_for_event.py
"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent))

import bcrypt
from sqlalchemy.orm import Session
from app.core.database import SessionLocal
from app.models.user import User, UserRole, JudgeType
from app.models.poster import Poster, PosterCategory, LeaderboardTrack
from app.models.evaluation import Evaluation
from app.models.assignment import Assignment, AssignmentHistory
from app.models.poster_score import PosterScore
from app.models.gap_pool import GapPool
from app.models.in_app_message import InAppMessage, MessageReceipt
from app.models.bpc_evaluation import BpcEvaluation

DEFAULT_PASSWORD = "1234"


def hash_password(p: str) -> str:
    return bcrypt.hashpw(p.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


# ---------- fake poster data ----------

RESEARCH_POSTERS = [
    ("Adaptive UI for Elderly Users: A Longitudinal Study", "UX/UI Design", "Aisha Patel"),
    ("LLM-Assisted Code Review in Software Teams", "AI", "Marcus Chen"),
    ("Gesture-Based Navigation for Motor-Impaired Users", "UX/UI Design", "Priya Nair"),
    ("Explainable AI in Medical Imaging Diagnosis", "AI", "Jordan Kim"),
    ("Crowdsourced Accessibility Audits via Mobile Devices", "Research/Capstone", "Sofia Reyes"),
    ("Privacy-Preserving Federated Learning on Edge Devices", "AI", "Daniel Park"),
    ("Multimodal Emotion Recognition in Online Learning", "AI", "Leila Hassan"),
    ("Human-Robot Collaboration in Warehouse Environments", "Research/Capstone", "Ethan Nguyen"),
    ("Reducing Cognitive Load in Dashboard Design", "UX/UI Design", "Chloe Martinez"),
    ("Conversational Agents for Mental Health Support", "AI", "Noah Walker"),
    ("Inclusive Design Patterns for Neurodiverse Users", "UX/UI Design", "Amara Osei"),
    ("Trust Calibration in Autonomous Vehicle Interfaces", "Research/Capstone", "Lucas Schmidt"),
    ("Eye-Tracking Heatmaps for E-Learning Optimization", "Research/Capstone", "Yuna Tanaka"),
    ("Bias Mitigation in Hiring Recommendation Systems", "AI", "Ravi Sharma"),
    ("Dark Pattern Detection Using NLP", "AI", "Isabelle Dupont"),
    ("Haptic Feedback Design for Surgical Simulation", "UX/UI Design", "Omar Khalil"),
    ("Voice Interface Usability Across Accent Groups", "Research/Capstone", "Elena Volkov"),
    ("Attention Modeling for Adaptive E-Textbooks", "AI", "James Okonkwo"),
    ("Cross-Cultural Color Perception in App Design", "UX/UI Design", "Min-Ji Lee"),
    ("Predictive Text Models for AAC Devices", "AI", "Fatima Al-Rashid"),
    ("Social VR Accessibility for Users with Disabilities", "Research/Capstone", "Tyler Brooks"),
    ("Privacy Nudges in Smart Home Interfaces", "UX/UI Design", "Nadia Petrov"),
    ("Participatory Design with Indigenous Communities", "Research/Capstone", "Carlos Flores"),
    ("Wearable Stress Detection During Remote Work", "Data Science", "Haruto Yamamoto"),
    ("Explainability vs. Accuracy Trade-off in Clinical NLP", "AI", "Grace Adeyemi"),
    ("AR Navigation Aid for Visually Impaired Pedestrians", "Research/Capstone", "Ben Kowalski"),
    ("Notification Overload and User Wellbeing", "UX/UI Design", "Mei-Ling Wu"),
    ("Affective Computing in Tutoring Systems", "AI", "Sven Larsson"),
]

DISCOVERY_SEEDS_POSTERS = [
    ("Campus Food Waste Tracker App", "Mobile App", "Zoe Thompson"),
    ("AI-Generated Study Flashcards from Lecture Notes", "AI", "Kenji Nakamura"),
    ("Peer-to-Peer Skill Exchange Platform", "Web Development", "Aaliya Mensah"),
    ("Gamified Physical Therapy Exercise App", "Game Development", "Luca Romano"),
    ("Real-Time Sign Language Translator", "Mobile App", "Temi Adeyinka"),
    ("Local Farmer's Market Discovery App", "Mobile App", "Hannah Fischer"),
    ("Smart Budgeting Tool for College Students", "Data Science", "Raj Pillai"),
    ("Volunteer Coordination Platform for Nonprofits", "Web Development", "Camille Morin"),
    ("AR Campus Tour for Prospective Students", "Mobile App", "Diego Vargas"),
    ("Community Mental Health Resource Finder", "Web Development", "Lily Chang"),
    ("Eco-Friendly Commute Planner", "Data Science", "Tobias Bauer"),
    ("Used Textbook Exchange Marketplace", "Web Development", "Amina Diallo"),
    ("Crowdfunded Local News Platform", "Web Development", "Patrick Muller"),
    ("Inclusive Gaming Controller for Limited Mobility", "Game Development", "Vera Sato"),
    ("Pet Adoption Matchmaking App", "Mobile App", "Chris Andersson"),
    ("Neighborhood Safety Reporting Tool", "Mobile App", "Blessing Eze"),
    ("AI Plant Care Assistant", "AI", "Nour Mansour"),
    ("Freelance Invoice & Tax Assistant", "Data Science", "Ingrid Holm"),
    ("Language Exchange Social Network", "Web Development", "Felipe Castro"),
    ("Accessible Cooking Guidance App", "Mobile App", "Rina Hashimoto"),
    ("Micro-Internship Matching Platform", "Web Development", "Abdul Rahman"),
    ("Sustainable Fashion Rating Browser Extension", "Other", "Emma Johansson"),
    ("Hyperlocal Event Discovery App", "Mobile App", "Kwame Asante"),
    ("Sleep Quality Tracker with Smart Alarm", "Data Science", "Petra Novak"),
    ("AI-Powered Resume Tailoring Tool", "AI", "Victor Okafor"),
    ("Community Tool-Sharing Platform", "Other", "Sara Lindqvist"),
    ("Stress-Aware Productivity Dashboard", "Data Science", "Mia Christiansen"),
    ("Interactive Public Transit Accessibility Map", "Other", "Arjun Menon"),
]

CATEGORY_MAP = {
    "AI": PosterCategory.AI,
    "Web Development": PosterCategory.WEB_DEVELOPMENT,
    "Mobile App": PosterCategory.MOBILE_APP,
    "Data Science": PosterCategory.DATA_SCIENCE,
    "Cybersecurity": PosterCategory.CYBERSECURITY,
    "Game Development": PosterCategory.GAME_DEVELOPMENT,
    "UX/UI Design": PosterCategory.UX_UI,
    "Research/Capstone": PosterCategory.RESEARCH_CAPSTONE,
    "Other": PosterCategory.OTHER,
}


def clear_event_data(db: Session):
    print("Clearing event data (keeping organizer accounts)...")
    db.query(MessageReceipt).delete(synchronize_session=False)
    db.query(InAppMessage).delete(synchronize_session=False)
    db.query(BpcEvaluation).delete(synchronize_session=False)
    db.query(Evaluation).delete(synchronize_session=False)
    db.query(AssignmentHistory).delete(synchronize_session=False)
    db.query(Assignment).delete(synchronize_session=False)
    db.query(GapPool).delete(synchronize_session=False)
    db.query(PosterScore).delete(synchronize_session=False)
    db.query(Poster).delete(synchronize_session=False)
    db.query(User).filter(User.role == UserRole.JUDGE).delete(synchronize_session=False)
    db.commit()
    print("  Cleared.")


def seed_judges(db: Session):
    print("Creating 45 external judge accounts...")
    pw_hash = hash_password(DEFAULT_PASSWORD)
    for i in range(1, 46):
        db.add(User(
            email=f"externalJudge{i:02d}@showcase.local",
            name=f"External Judge {i:02d}",
            hashed_password=pw_hash,
            role=UserRole.JUDGE,
            judge_type=JudgeType.EXTERNAL,
            is_active=True,
            judge_role="regular",
            account_status="available",
            token_version=0,
            account_number=i,
        ))
    db.commit()
    print("  Created externalJudge01-45@showcase.local")


def seed_posters(db: Session):
    print("Creating 56 posters (28 research + 28 discovery_seeds)...")
    for title, cat_str, student in RESEARCH_POSTERS:
        db.add(Poster(
            title=title,
            category=CATEGORY_MAP[cat_str],
            leaderboard_track=LeaderboardTrack.RESEARCH,
            student_name=student,
            external_slots=5,
            student_slots=0,
        ))
    for title, cat_str, student in DISCOVERY_SEEDS_POSTERS:
        db.add(Poster(
            title=title,
            category=CATEGORY_MAP[cat_str],
            leaderboard_track=LeaderboardTrack.DISCOVERY_SEEDS,
            student_name=student,
            external_slots=5,
            student_slots=0,
        ))
    db.commit()
    print(f"  Created {len(RESEARCH_POSTERS)} research + {len(DISCOVERY_SEEDS_POSTERS)} discovery_seeds posters.")


def main():
    db: Session = SessionLocal()
    try:
        print("=" * 60)
        print("EVENT RESET")
        print("=" * 60)
        clear_event_data(db)
        seed_judges(db)
        seed_posters(db)
        print("=" * 60)
        print("Done. Ready for event.")
        print("  Judges : externalJudge01-45@showcase.local / 1234")
        print("  Posters: 56 total (28 research, 28 discovery_seeds)")
        print("=" * 60)
    except Exception as e:
        db.rollback()
        print(f"ERROR: {e}")
        import traceback; traceback.print_exc()
    finally:
        db.close()


if __name__ == "__main__":
    main()
