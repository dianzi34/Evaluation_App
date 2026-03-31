#!/usr/bin/env python3
"""
Create test data for MVP demonstration
All accounts use hardcoded password: "1234"
"""
import sys
from pathlib import Path

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent.parent))

from sqlalchemy.orm import Session
from app.core.database import SessionLocal
import bcrypt
from app.models.user import User, UserRole, JudgeType
from app.models.poster import Poster, PosterCategory, LeaderboardTrack
from app.models.assignment import Assignment
from app.models.evaluation import Evaluation

# Hardcoded password for all accounts
DEFAULT_PASSWORD = "1234"

def hash_password(password: str) -> str:
    """Hash password using bcrypt directly"""
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')


def create_users(db: Session):
    """Create all users (organizer + judges)"""
    print("Creating users...")
    
    # Hash password once for all users
    hashed_password = hash_password(DEFAULT_PASSWORD)
    
    # Create Organizer
    organizer = User(
        email="organizer@university.edu",
        name="Event Organizer",
        hashed_password=hashed_password,
        role=UserRole.ORGANIZER,  # This will be converted to "organizer" by SQLAlchemy
        is_active=True,
    )
    db.add(organizer)
    db.flush()  # Get the ID
    
    # Create External Judges
    external_judges = [
        {"email": "ExternalJudge1@gmail.com", "name": "External Judge 1"},
        {"email": "ExternalJudge2@gmail.com", "name": "External Judge 2"},
        {"email": "ExternalJudge3@gmail.com", "name": "External Judge 3"},
        {"email": "ExternalJudge4@gmail.com", "name": "External Judge 4"},
    ]
    
    # Create Student Judges
    student_judges = [
        {"email": "StudentJudge1@gmail.com", "name": "Student Judge 1"},
        {"email": "StudentJudge2@gmail.com", "name": "Student Judge 2"},
        {"email": "StudentJudge3@gmail.com", "name": "Student Judge 3"},
        {"email": "StudentJudge4@gmail.com", "name": "Student Judge 4"},
    ]
    
    judge_objects = []
    
    for judge_data in external_judges:
        judge = User(
            email=judge_data["email"],
            name=judge_data["name"],
            hashed_password=hashed_password,
            role=UserRole.JUDGE,
            judge_type=JudgeType.EXTERNAL,
            is_active=True,
            judge_role="regular",
            account_status="available",
            token_version=0,
        )
        db.add(judge)
        judge_objects.append(judge)
    
    for judge_data in student_judges:
        judge = User(
            email=judge_data["email"],
            name=judge_data["name"],
            hashed_password=hashed_password,
            role=UserRole.JUDGE,
            judge_type=JudgeType.STUDENT,
            is_active=True,
            judge_role="regular",
            account_status="available",
            token_version=0,
        )
        db.add(judge)
        judge_objects.append(judge)
    
    db.commit()
    print(f"✅ Created 1 organizer and {len(judge_objects)} judges")
    
    return organizer, judge_objects


def create_posters(db: Session):
    """Create test posters"""
    print("Creating posters...")
    
    posters_data = [
        {"title": "AI-Powered Healthcare Assistant", "category": PosterCategory.AI, "student_name": "Alice Chen"},
        {"title": "Sustainable Energy Management System", "category": PosterCategory.DATA_SCIENCE, "student_name": "Bob Zhang"},
        {"title": "Mobile Learning Platform", "category": PosterCategory.MOBILE_APP, "student_name": "Carol Wang"},
        {"title": "Cybersecurity Threat Detection", "category": PosterCategory.CYBERSECURITY, "student_name": "David Li"},
        {"title": "Interactive Game Design", "category": PosterCategory.GAME_DEVELOPMENT, "student_name": "Eva Liu"},
        {"title": "E-commerce Web Application", "category": PosterCategory.WEB_DEVELOPMENT, "student_name": "Frank Zhao"},
    ]
    
    poster_objects = []
    # Alternate tracks: 3 research, 3 discovery_seeds
    tracks = [LeaderboardTrack.RESEARCH] * 3 + [LeaderboardTrack.DISCOVERY_SEEDS] * 3
    for i, poster_data in enumerate(posters_data):
        poster = Poster(
            title=poster_data["title"],
            category=poster_data["category"],
            leaderboard_track=tracks[i],
            student_name=poster_data["student_name"],
            qr_code=None,  # Optional for now
        )
        db.add(poster)
        poster_objects.append(poster)
    
    db.commit()
    print(f"✅ Created {len(poster_objects)} posters")
    
    return poster_objects


def create_assignments(db: Session, judges: list, posters: list):
    """Create assignments based on the image data"""
    print("Creating assignments...")
    
    # Get judges by email for easier lookup
    judge_dict = {judge.email: judge for judge in judges}
    
    # Assignments from the image:
    # ExternalJudge1, ExternalJudge2, StudentJudge1, StudentJudge2 -> poster1,2,3
    # ExternalJudge3, ExternalJudge4, StudentJudge3, StudentJudge4 -> poster4,5,6
    
    assignments_created = 0
    
    # Group 1: poster1,2,3 (indices 0,1,2) — 3 external + 2 student
    group1_judges = [
        "ExternalJudge1@gmail.com",
        "ExternalJudge2@gmail.com",
        "ExternalJudge3@gmail.com",
        "StudentJudge1@gmail.com",
        "StudentJudge2@gmail.com",
    ]

    for judge_email in group1_judges:
        if judge_email in judge_dict:
            judge = judge_dict[judge_email]
            slot = "external" if "External" in judge_email else "student"
            for poster_idx in [0, 1, 2]:  # poster1,2,3
                if poster_idx < len(posters):
                    assignment = Assignment(
                        poster_id=posters[poster_idx].id,
                        judge_id=judge.id,
                        slot_type=slot,
                        is_confirmed=True,
                        assignment_type="manual",
                    )
                    db.add(assignment)
                    assignments_created += 1

    # Group 2: poster4,5,6 (indices 3,4,5) — 3 external + 2 student
    group2_judges = [
        "ExternalJudge2@gmail.com",
        "ExternalJudge3@gmail.com",
        "ExternalJudge4@gmail.com",
        "StudentJudge3@gmail.com",
        "StudentJudge4@gmail.com",
    ]

    for judge_email in group2_judges:
        if judge_email in judge_dict:
            judge = judge_dict[judge_email]
            slot = "external" if "External" in judge_email else "student"
            for poster_idx in [3, 4, 5]:  # poster4,5,6
                if poster_idx < len(posters):
                    assignment = Assignment(
                        poster_id=posters[poster_idx].id,
                        judge_id=judge.id,
                        slot_type=slot,
                        is_confirmed=True,
                        assignment_type="manual",
                    )
                    db.add(assignment)
                    assignments_created += 1
    
    db.commit()
    print(f"✅ Created {assignments_created} assignments")
    
    return assignments_created


def main():
    """Main function to create all test data"""
    db: Session = SessionLocal()
    
    try:
        print("=" * 80)
        print("Creating Test Data for MVP")
        print("=" * 80)
        print(f"\nAll accounts will use password: {DEFAULT_PASSWORD}\n")
        
        # Check if data already exists
        existing_users = db.query(User).count()
        if existing_users > 0:
            print(f"⚠️  Found {existing_users} existing users. Clearing all data...")
            db.query(Evaluation).delete()
            db.query(Assignment).delete()
            db.query(Poster).delete()
            db.query(User).delete()
            db.commit()
            print("✅ Cleared existing data\n")
        
        # Create data
        organizer, judges = create_users(db)
        posters = create_posters(db)
        assignments_count = create_assignments(db, judges, posters)
        
        print("\n" + "=" * 80)
        print("✅ Test Data Created Successfully!")
        print("=" * 80)
        print("\n📋 Account Summary:")
        print(f"  • Organizer: organizer@university.edu / {DEFAULT_PASSWORD}")
        print(f"  • External Judges: 4 accounts (ExternalJudge1-4@gmail.com)")
        print(f"  • Student Judges: 4 accounts (StudentJudge1-4@gmail.com)")
        print(f"  • All passwords: {DEFAULT_PASSWORD}")
        print(f"\n📊 Data Summary:")
        print(f"  • Posters: {len(posters)}")
        print(f"  • Assignments: {assignments_count}")
        print("\n" + "=" * 80)
        
    except Exception as e:
        db.rollback()
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
    finally:
        db.close()


if __name__ == "__main__":
    main()

