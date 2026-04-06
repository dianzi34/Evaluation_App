"""Judge monitor display_id: account_number + email inference (not global ordinal)."""

from app.api.organizer import monitor as monitor_mod
from app.models.user import JudgeType, User, UserRole


def _ju(**kw) -> User:
    base = dict(
        email="x@y.z",
        name="N",
        hashed_password="x",
        role=UserRole.JUDGE,
        is_active=True,
    )
    base.update(kw)
    return User(**base)


def test_display_id_uses_account_number_not_ordinal():
    j = _ju(judge_type=JudgeType.STUDENT, account_number=1, email="livesim_stu_r_01@livesim.local")
    assert monitor_mod._judge_display_id(j) == "SJ-P1"


def test_display_id_student_backup_range():
    j = _ju(judge_type=JudgeType.STUDENT, account_number=205, email="livesim_stu_b_05@livesim.local")
    assert monitor_mod._judge_display_id(j) == "SJ-PB5"


def test_display_id_gmail_null_account_parsed():
    j = _ju(
        judge_type=JudgeType.STUDENT,
        account_number=None,
        email="StudentJudge1@gmail.com",
        name="Student Judge 1",
    )
    assert monitor_mod._judge_display_id(j) == "SJ-1"


def test_display_id_external_gmail():
    j = _ju(
        judge_type=JudgeType.EXTERNAL,
        account_number=None,
        email="ExternalJudge2@gmail.com",
    )
    assert monitor_mod._judge_display_id(j) == "EJ-2"


def test_display_id_showcase_pool_student():
    j = _ju(
        judge_type=JudgeType.STUDENT,
        account_number=7,
        email="studentJudge07@showcase.local",
    )
    assert monitor_mod._judge_display_id(j) == "SJ-P7"


def test_display_id_showcase_pool_external():
    j = _ju(
        judge_type=JudgeType.EXTERNAL,
        account_number=12,
        email="externalJudge12@showcase.local",
    )
    assert monitor_mod._judge_display_id(j) == "EJ-P12"


def test_monitor_judge_sort_key_gmail_before_local_seed_showcase_and_livesim_same_tier():
    g_ext = _ju(id=10, judge_type=JudgeType.EXTERNAL, email="ExternalJudge1@gmail.com")
    p_ext = _ju(id=5, judge_type=JudgeType.EXTERNAL, email="externalJudge01@showcase.local")
    ls_ext = _ju(id=99, judge_type=JudgeType.EXTERNAL, email="livesim_ext_r_01@livesim.local")
    ordered = sorted([ls_ext, p_ext, g_ext], key=monitor_mod._monitor_judge_sort_key)
    assert [j.id for j in ordered] == [10, 5, 99]
