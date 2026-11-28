import subprocess
import tempfile
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.models.editorial import NewsScript, ScriptVersion
from app.models.news import ConsentRecord, NewsCategory, NewsStory
from app.models.production import (
    FinalBroadcast,
    PresenterAssignment,
    Programme,
    ProgrammeSegment,
    Recording,
    RecordingReview,
    RenderJob,
)
from app.models.system import SystemSetting
from app.models.engagement import Poll, PollOption
from app.models.individual_news import IndividualNews, Student
from app.models.user import PresenterProfile, Role, User, UserRole
from app.services.ai_editorial import _build_local_editorial_package
from app.services.individual_news_generator import STUDENT_DIRECTORY_NAMES, build_individual_news_package
from app.services.storage import storage_service


ROLES = [
    ("user", "Submits friendship news stories and tracks broadcasts"),
    ("presenter", "Records human anchor, reporter, and panel segments"),
    ("editor", "Reviews scripts, assigns presenters, approves recordings, triggers renders"),
    ("admin", "Full newsroom and system administration"),
]

CATEGORIES = [
    {
        "slug": "breaking-news",
        "name": "Breaking News",
        "department_code": "breaking_news",
        "description": "Urgent coverage of sudden friendship betrayals, late arrivals, and group-chat alerts.",
        "badge_color": "#D71920",
        "default_template": "urgent_bulletin",
    },
    {
        "slug": "investigation",
        "name": "Investigation Department",
        "department_code": "investigation",
        "description": "Case-numbered dossiers investigating missing snacks, vanished project partners, and mysteries.",
        "badge_color": "#F4C542",
        "default_template": "investigative_dossier",
    },
    {
        "slug": "sports",
        "name": "Sports Department",
        "department_code": "sports",
        "description": "Championship coverage of Sleeping Marathons, Procrastination Leagues, and Excuse Tournaments.",
        "badge_color": "#1E88E5",
        "default_template": "sports_desk",
    },
    {
        "slug": "entertainment",
        "name": "Entertainment Department",
        "department_code": "entertainment",
        "description": "Velvet-carpet gossip, friend awards, and dramatic wardrobe or karaoke exclusives.",
        "badge_color": "#C2185B",
        "default_template": "velvet_carpet",
    },
    {
        "slug": "weather",
        "name": "Friendship Weather Department",
        "department_code": "weather",
        "description": "Doppler forecasts for excuse probability, laziness fronts, and attitude storm warnings.",
        "badge_color": "#00897B",
        "default_template": "doppler_radar",
    },
    {
        "slug": "debate",
        "name": "Debate & Discussion",
        "department_code": "debate",
        "description": "Multi-presenter newsroom panels dissecting everyday friendship controversies.",
        "badge_color": "#D71920",
        "default_template": "crosstalk_panel",
    },
    {
        "slug": "campus-news",
        "name": "Campus News",
        "department_code": "campus_news",
        "description": "College incidents, canteen chronicles, and lighthearted fictional campus comedy coverage.",
        "badge_color": "#D71920",
        "default_template": "campus_dispatch",
    },
    {
        "slug": "technology",
        "name": "Technology",
        "department_code": "technology",
        "description": "Tech-desk satire, browser-tab marathons, and autocorrect misadventures.",
        "badge_color": "#0284C7",
        "default_template": "tech_bulletin",
    },
    {
        "slug": "special-reports",
        "name": "Special Reports",
        "department_code": "special_reports",
        "description": "Deep-dive multi-reporter friendship documentaries and milestone retrospectives.",
        "badge_color": "#F4C542",
        "default_template": "primetime_documentary",
    },
]


def _ensure_demo_clip_bytes(label: str, duration_sec: int = 4) -> bytes:
    """Create a real short MP4 demo recording labeled as sample demo footage using FFmpeg."""
    import sys
    video_engine_root = Path(__file__).resolve().parents[3] / "video-engine"
    if str(video_engine_root) not in sys.path:
        sys.path.insert(0, str(video_engine_root))
    from rendering.ffmpeg_pipeline import find_ffmpeg_executable, render_slate_png

    ffmpeg = find_ffmpeg_executable(get_settings().FFMPEG_PATH)
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        png_path = tmp / "demo_cam.png"
        mp4_path = tmp / "demo_cam.mp4"
        render_slate_png(
            png_path,
            width=1280,
            height=720,
            headline=label,
            subline="DEMO MODE RECORDING — REPLACE WITH REAL HUMAN PRESENTER CAMERA FOOTAGE",
            badge="SAMPLE STUDIO CAM",
        )
        subprocess.run(
            [
                ffmpeg, "-y",
                "-loop", "1", "-t", str(duration_sec), "-i", str(png_path),
                "-f", "lavfi", "-t", str(duration_sec), "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
                "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-shortest",
                str(mp4_path),
            ],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=True,
        )
        return mp4_path.read_bytes()


def seed_initial_data(db: Session) -> None:
    settings = get_settings()

    # 1. Roles
    role_map: dict[str, Role] = {}
    for name, desc in ROLES:
        role = db.query(Role).filter(Role.name == name).first()
        if not role:
            role = Role(name=name, description=desc)
            db.add(role)
            db.flush()
        role_map[name] = role

    # 2. Categories
    cat_map: dict[str, NewsCategory] = {}
    for c in CATEGORIES:
        cat = db.query(NewsCategory).filter(NewsCategory.slug == c["slug"]).first()
        if not cat:
            cat = NewsCategory(**c)
            db.add(cat)
            db.flush()
        cat_map[c["department_code"]] = cat

    # 3. Default System Settings
    default_settings = [
        ("max_upload_image_mb", {"value": settings.MAX_UPLOAD_IMAGE_MB}, "Maximum allowed image upload size in MB"),
        ("max_upload_video_mb", {"value": settings.MAX_UPLOAD_VIDEO_MB}, "Maximum allowed video upload size in MB"),
        ("default_render_profile", {"value": settings.DEFAULT_RENDER_PROFILE}, "Default FFmpeg render profile"),
        ("require_explicit_fiction_banner", {"value": True}, "Always display fictional comedy disclaimer on broadcasts"),
    ]
    for key, val, desc in default_settings:
        if not db.query(SystemSetting).filter(SystemSetting.key == key).first():
            db.add(SystemSetting(key=key, value=val, description=desc))

    db.commit()

    seed_individual_students_and_news(db)

    if db.query(Poll).count() == 0:
        p1 = Poll(question="Which friend excuse deserves SOCH TAK's Breaking News Desk tonight?")
        db.add(p1)
        db.flush()
        db.add_all([
            PollOption(poll_id=p1.id, label="'Just leaving in 5 minutes' (still at home)", votes_count=18),
            PollOption(poll_id=p1.id, label="'Phone was on silent' (watching reels)", votes_count=14),
            PollOption(poll_id=p1.id, label="'Stuck in unexpected traffic' (just woke up)", votes_count=22),
        ])
        db.commit()

    if not settings.DEMO_MODE:
        return

    # Ensure female anchor demo account exists even on existing demo DBs
    if db.query(User).count() > 0:
        if not db.query(User).filter(User.email == "female_anchor@fnn24x7.local").first():
            fa = User(
                email="female_anchor@fnn24x7.local",
                username="ananya_anchor",
                full_name="Ananya Rao",
                password_hash=hash_password("Anchor1234!"),
                is_active=True,
                is_verified=True,
            )
            db.add(fa)
            db.flush()
            db.add(UserRole(user_id=fa.id, role_id=role_map["presenter"].id))
            db.add(
                PresenterProfile(
                    user_id=fa.id,
                    display_name="Ananya Rao",
                    primary_role="Breaking News Anchor",
                    roles_supported=["Breaking News Anchor", "Main News Anchor", "Special Correspondent"],
                    bio="Lead Kannada-English Breaking News female anchor on SOCH TAK.",
                    experience_notes="Studio A human voice narration specialist.",
                    is_available=True,
                    approval_status="approved",
                    total_recordings_count=9,
                )
            )
            db.commit()
        return

    def _create_user(email: str, username: str, full_name: str, password: str, roles: list[str]) -> User:
        u = User(
            email=email,
            username=username,
            full_name=full_name,
            password_hash=hash_password(password),
            is_active=True,
            is_verified=True,
        )
        db.add(u)
        db.flush()
        for rname in roles:
            db.add(UserRole(user_id=u.id, role_id=role_map[rname].id))
        return u

    admin_user = _create_user("admin@fnn24x7.local", "fnn_admin", "Chief Network Director", "Admin1234!", ["admin", "editor"])
    editor_user = _create_user("editor@fnn24x7.local", "fnn_editor", "Maya Verma (Senior Producer)", "Editor1234!", ["editor"])
    anchor_user = _create_user("anchor@fnn24x7.local", "aarav_anchor", "Aarav Mehta", "Presenter1234!", ["presenter"])
    female_anchor_user = _create_user("female_anchor@fnn24x7.local", "ananya_anchor", "Ananya Rao", "Anchor1234!", ["presenter"])
    reporter_user = _create_user("reporter@fnn24x7.local", "neha_reporter", "Neha Kapoor", "Presenter1234!", ["presenter"])
    sports_user = _create_user("sports@fnn24x7.local", "kabir_sports", "Kabir Gill", "Presenter1234!", ["presenter"])
    demo_user = _create_user("user@fnn24x7.local", "rohan_user", "Rohan Sharma", "User1234!", ["user"])

    anchor_profile = PresenterProfile(
        user_id=anchor_user.id,
        display_name="Aarav Mehta",
        primary_role="Main News Anchor",
        roles_supported=["Main News Anchor", "Co-Anchor", "Debate Moderator"],
        bio="Lead prime-time anchor specializing in deadpan delivery of wildly trivial friend emergencies.",
        experience_notes="120+ fictional prime-time bulletins delivered with zero laughter breaks.",
        is_available=True,
        approval_status="approved",
        total_recordings_count=14,
    )
    reporter_profile = PresenterProfile(
        user_id=reporter_user.id,
        display_name="Neha Kapoor",
        primary_role="Field Reporter",
        roles_supported=["Field Reporter", "Breaking News Anchor", "Special Correspondent"],
        bio="On-location correspondent covering coffee-shop standoffs and late group project arrivals.",
        experience_notes="Equipped with 16:9 mobile rig and emergency umbrella.",
        is_available=True,
        approval_status="approved",
        total_recordings_count=11,
    )
    sports_profile = PresenterProfile(
        user_id=sports_user.id,
        display_name="Kabir Gill",
        primary_role="Sports Presenter",
        roles_supported=["Sports Presenter", "Panelist", "Interview Host"],
        bio="Analyst for the Procrastination Premier League and Competitive Napping circuits.",
        experience_notes="Former collegiate snack-draft commentator.",
        is_available=True,
        approval_status="approved",
        total_recordings_count=8,
    )
    female_anchor_profile = PresenterProfile(
        user_id=female_anchor_user.id,
        display_name="Ananya Rao",
        primary_role="Breaking News Anchor",
        roles_supported=["Breaking News Anchor", "Main News Anchor", "Special Correspondent"],
        bio="Lead Kannada-English Breaking News female anchor on SOCH TAK.",
        experience_notes="Studio A human voice narration specialist.",
        is_available=True,
        approval_status="approved",
        total_recordings_count=9,
    )
    db.add_all([anchor_profile, female_anchor_profile, reporter_profile, sports_profile])
    db.flush()

    now = datetime.now(timezone.utc)

    # Sample Story 1: Published Breaking News Programme (with real FFmpeg-rendered sample broadcast)
    s1 = NewsStory(
        author_id=demo_user.id,
        category_id=cat_map["breaking_news"].id,
        assigned_editor_id=editor_user.id,
        case_code="FNN-0001",
        title="Rahul Promises Five Minutes, Arrives Three Hours Later",
        friend_display_name="Rahul",
        incident_description="Rahul messaged the group saying 'leaving in 5 minutes' at 9:00 AM for college meetup and walked through the gate at 12:04 PM holding an iced coffee.",
        department="breaking_news",
        broadcast_format="full_bulletin",
        incident_date="2026-11-20",
        location_description="Main Campus Gate",
        additional_context="Everyone had already finished breakfast and two lectures.",
        preferred_duration_sec=90,
        workflow_stage="PUBLISHED",
        published_by_id=editor_user.id,
        published_at=now,
        is_featured=True,
    )
    db.add(s1)
    db.flush()
    db.add(ConsentRecord(
        story_id=s1.id,
        user_id=demo_user.id,
        media_permission_confirmed=True,
        comedy_fiction_acknowledged=True,
        non_defamatory_confirmed=True,
        confirmed_at=now,
    ))

    pkg1 = _build_local_editorial_package(s1)
    script1 = NewsScript(
        story_id=s1.id,
        created_by_id=editor_user.id,
        approved_by_id=editor_user.id,
        status="approved",
        approved_at=now,
        **pkg1,
    )
    db.add(script1)
    db.flush()
    db.add(ScriptVersion(script_id=script1.id, edited_by_id=editor_user.id, version_number=1, change_summary="Initial demo script", snapshot_json=pkg1))

    prog1 = Programme(
        story_id=s1.id,
        lead_editor_id=editor_user.id,
        title="BREAKING: Rahul Promises Five Minutes — Three Hours Later, No Movement",
        template_code="urgent_bulletin",
        status="published",
        ticker_text=pkg1["breaking_ticker"],
        target_resolution="1280x720",
        is_broadcast_approved=True,
        approved_at=now,
    )
    db.add(prog1)
    db.flush()

    seg_open = ProgrammeSegment(
        programme_id=prog1.id,
        segment_type="channel_opening",
        title="FNN 24×7 Channel Opening",
        sequence_order=1,
        duration_sec=4,
        layout_mode="graphic_card",
        is_mandatory=False,
    )
    seg_anchor = ProgrammeSegment(
        programme_id=prog1.id,
        segment_type="anchor_intro",
        title="Main Anchor Desk Intro",
        sequence_order=2,
        duration_sec=4,
        layout_mode="presenter_full",
        lower_third_title="BREAKING: FIVE MINUTES TURNS INTO THREE HOURS",
        lower_third_subtitle="Main Campus Gate • Comedy Desk",
        script_excerpt=pkg1["anchor_1_dialogue"],
        is_mandatory=True,
    )
    seg_close = ProgrammeSegment(
        programme_id=prog1.id,
        segment_type="channel_closing",
        title="FNN 24×7 Closing Credits",
        sequence_order=3,
        duration_sec=4,
        layout_mode="graphic_card",
        is_mandatory=False,
    )
    db.add_all([seg_open, seg_anchor, seg_close])
    db.flush()

    assign1 = PresenterAssignment(
        programme_id=prog1.id,
        segment_id=seg_anchor.id,
        presenter_id=anchor_profile.id,
        assigned_by_id=editor_user.id,
        role_name="Main News Anchor",
        recording_instructions="Deliver with grave prime-time seriousness. Look straight into lens.",
        script_text=pkg1["anchor_1_dialogue"],
        expected_duration_sec=15,
        status="included_in_final_broadcast",
        is_locked=True,
    )
    db.add(assign1)
    db.flush()

    try:
        demo_clip_bytes = _ensure_demo_clip_bytes("DEMO ANCHOR: AARAV MEHTA (FNN DESK)", duration_sec=4)
        rec_key = storage_service.save_bytes(f"recordings/{assign1.id}", "demo_anchor_take1.mp4", demo_clip_bytes, "video/mp4")
        rec1 = Recording(
            assignment_id=assign1.id,
            presenter_id=anchor_profile.id,
            version_number=1,
            source_mode="prerecorded_upload",
            storage_key=rec_key,
            original_filename="demo_anchor_take1.mp4",
            mime_type="video/mp4",
            file_size_bytes=len(demo_clip_bytes),
            duration_sec=4.0,
            width=1280,
            height=720,
            fps=30.0,
            status="approved",
            is_selected_for_broadcast=True,
            is_locked=True,
        )
        db.add(rec1)
        db.flush()
        db.add(RecordingReview(recording_id=rec1.id, reviewer_id=editor_user.id, decision="approved", notes="Demo sample approved"))

        rj1 = RenderJob(
            programme_id=prog1.id,
            triggered_by_id=editor_user.id,
            render_profile="preview",
            status="queued",
            progress_percent=0,
            current_step="Queued demo assembly",
        )
        db.add(rj1)
        db.commit()

        from app.services.video_renderer import execute_render_job
        execute_render_job(rj1.id)
        db.refresh(rj1)
        if rj1.status == "completed" and rj1.output_storage_key:
            prog1.status = "published"
            s1.workflow_stage = "published"
            fb = FinalBroadcast(
                programme_id=prog1.id,
                render_job_id=rj1.id,
                published_by_id=editor_user.id,
                slug="fnn-0001-rahul-five-minutes",
                headline=pkg1["headline"],
                description=pkg1["story_summary"],
                category_slug="breaking-news",
                category_name="Breaking News",
                video_storage_key=rj1.output_storage_key,
                thumbnail_storage_key=rj1.thumbnail_storage_key,
                duration_sec=rj1.output_duration_sec or 12.0,
                presenter_credits=["Aarav Mehta (Main News Anchor)"],
                allow_download=True,
                is_published=True,
                view_count=412,
                published_at=now,
            )
            db.add(fb)
    except Exception:
        db.rollback()

    # Sample Story 2: Investigation in Recording Stage (gives presenters & editors live active work!)
    s2 = NewsStory(
        author_id=demo_user.id,
        category_id=cat_map["investigation"].id,
        assigned_editor_id=editor_user.id,
        case_code="CASE-0042",
        title="The Missing Group Project Contribution",
        friend_display_name="Siddharth",
        incident_description="Siddharth claimed he edited 40 slides overnight, yet slide revision history shows only changing the font of his own name on the title page.",
        department="investigation",
        broadcast_format="investigative_special",
        incident_date="2026-11-24",
        location_description="University Library Study Room 4",
        preferred_duration_sec=150,
        workflow_stage="READY_FOR_REVIEW",
        is_featured=True,
    )
    db.add(s2)
    db.flush()
    db.add(ConsentRecord(
        story_id=s2.id,
        user_id=demo_user.id,
        media_permission_confirmed=True,
        comedy_fiction_acknowledged=True,
        non_defamatory_confirmed=True,
        confirmed_at=now,
    ))
    pkg2 = _build_local_editorial_package(s2)
    script2 = NewsScript(story_id=s2.id, created_by_id=editor_user.id, approved_by_id=editor_user.id, status="approved", approved_at=now, **pkg2)
    db.add(script2)
    db.flush()

    prog2 = Programme(
        story_id=s2.id,
        lead_editor_id=editor_user.id,
        title="CASE 0042: The Missing Group Project Contribution",
        template_code="investigative_dossier",
        status="recording",
        ticker_text=pkg2["breaking_ticker"],
    )
    db.add(prog2)
    db.flush()

    seg2_open = ProgrammeSegment(programme_id=prog2.id, segment_type="channel_opening", title="FNN Investigates Sting", sequence_order=1, duration_sec=6, layout_mode="graphic_card", is_mandatory=False)
    seg2_anchor = ProgrammeSegment(programme_id=prog2.id, segment_type="anchor_intro", title="Anchor Dossier Intro", sequence_order=2, duration_sec=25, layout_mode="presenter_full", lower_third_title="CASE 0042: MISSING SLIDES", lower_third_subtitle="Investigation Desk", script_excerpt=pkg2["anchor_1_dialogue"], is_mandatory=True)
    seg2_field = ProgrammeSegment(programme_id=prog2.id, segment_type="field_report", title="Library Field Report", sequence_order=3, duration_sec=25, layout_mode="pip_media", lower_third_title="REVISION HISTORY REVIEW", lower_third_subtitle="Field Correspondent Neha Kapoor", script_excerpt=pkg2["reporter_dialogue"], is_mandatory=True)
    seg2_close = ProgrammeSegment(programme_id=prog2.id, segment_type="channel_closing", title="FNN Sign-Off", sequence_order=4, duration_sec=6, layout_mode="graphic_card", is_mandatory=False)
    db.add_all([seg2_open, seg2_anchor, seg2_field, seg2_close])
    db.flush()

    db.add_all([
        PresenterAssignment(
            programme_id=prog2.id,
            segment_id=seg2_anchor.id,
            presenter_id=anchor_profile.id,
            assigned_by_id=editor_user.id,
            role_name="Main News Anchor",
            recording_instructions="Use investigative tone. Pause briefly before reading the title-page font detail.",
            script_text=pkg2["anchor_1_dialogue"],
            expected_duration_sec=25,
            status="assigned",
        ),
        PresenterAssignment(
            programme_id=prog2.id,
            segment_id=seg2_field.id,
            presenter_id=reporter_profile.id,
            assigned_by_id=editor_user.id,
            role_name="Field Reporter",
            recording_instructions="Hold notebook or tablet while reporting from desk or hallway.",
            script_text=pkg2["reporter_dialogue"],
            expected_duration_sec=25,
            status="assigned",
        ),
    ])

    # Sample Story 3: Sports Department (Newly submitted, awaiting script approval)
    s3 = NewsStory(
        author_id=demo_user.id,
        category_id=cat_map["sports"].id,
        case_code="FNN-0043",
        title="National Sleeping Championship — 14-Hour Unbroken Streak",
        friend_display_name="Vikram",
        incident_description="Vikram slept straight through 6 alarms, two doorbells, and a cricket match broadcast at full volume, waking up asking if it was still morning.",
        department="sports",
        broadcast_format="sports_highlight",
        incident_date="2026-11-25",
        location_description="Hostel Block B, Room 212",
        preferred_duration_sec=120,
        workflow_stage="READY_FOR_REVIEW",
        is_featured=False,
    )
    db.add(s3)
    db.flush()
    db.add(ConsentRecord(
        story_id=s3.id,
        user_id=demo_user.id,
        media_permission_confirmed=True,
        comedy_fiction_acknowledged=True,
        non_defamatory_confirmed=True,
        confirmed_at=now,
    ))
    pkg3 = _build_local_editorial_package(s3)
    db.add(NewsScript(story_id=s3.id, created_by_id=demo_user.id, status="draft", **pkg3))

    db.commit()


def seed_individual_students_and_news(db: Session) -> None:
    """Seed all 56 individual student records and their unique news reports (no phone numbers, no team grouping)."""
    for idx, name in enumerate(STUDENT_DIRECTORY_NAMES):
        student = db.query(Student).filter(Student.display_name == name).first()
        if not student:
            student = Student(display_name=name)
            db.add(student)
            db.flush()

        existing_news = db.query(IndividualNews).filter(IndividualNews.student_id == student.id).first()
        if not existing_news:
            pkg = build_individual_news_package(idx, name, variant=0)
            db.add(
                IndividualNews(
                    student_id=student.id,
                    news_code=pkg["news_code"],
                    headline=pkg["headline"],
                    secondary_headline=pkg["secondary_headline"],
                    department=pkg["department"],
                    programme_format=pkg["programme_format"],
                    incident_description=pkg["incident_description"],
                    article=pkg["article"],
                    anchor_1_script=pkg["anchor_1_script"],
                    anchor_2_script=pkg["anchor_2_script"],
                    reporter_script=pkg["reporter_script"],
                    discussion_script=pkg["discussion_script"],
                    discussion_questions=pkg["discussion_questions"],
                    ticker_text=pkg["ticker_text"],
                    final_verdict=pkg["final_verdict"],
                    approval_status="draft",
                    production_status="not_started",
                    generation_variant=0,
                )
            )
    db.commit()
