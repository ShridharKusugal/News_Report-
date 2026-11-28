import json
from typing import Any
import httpx

from app.core.config import get_settings
from app.models.news import NewsStory

DEPARTMENT_TEMPLATES: dict[str, dict[str, Any]] = {
    "breaking_news": {
        "label": "Breaking News",
        "tone": "Urgent live broadcast desk alert with dramatic comedic gravity",
        "opening_hook": "We interrupt your regularly scheduled group chat with an urgent FNN 24x7 bulletin.",
    },
    "investigation": {
        "label": "Investigation Department",
        "tone": "Serious investigative dossier examining mundane friendship mysteries",
        "opening_hook": "Tonight on FNN Investigates, our desk opens an official file into an unexplained friendship anomaly.",
    },
    "sports": {
        "label": "Sports Department",
        "tone": "High-energy championship sports desk commentary",
        "opening_hook": "Welcome to FNN SportsCenter, where endurance, excuses, and competitive napping take center stage.",
    },
    "entertainment": {
        "label": "Entertainment Department",
        "tone": "Red-carpet celebrity gossip & awards-night satire",
        "opening_hook": "Live from the Friendship Velvet Carpet, FNN Entertainment tracks tonight's most talked-about appearance.",
    },
    "weather": {
        "label": "Friendship Weather Department",
        "tone": "Meteorological radar forecast for mood swings, excuse fronts, and laziness systems",
        "opening_hook": "Good evening from the FNN Friendship Doppler Center, tracking high-pressure excuse fronts moving across the group.",
    },
    "debate": {
        "label": "Debate & Discussion",
        "tone": "Structured prime-time panel debate with opposing humorous viewpoints",
        "opening_hook": "Tonight on SOCH TAK Crosstalk, our panel convenes to examine the question dividing the entire friend circle.",
    },
    "campus_news": {
        "label": "Campus News",
        "tone": "Vibrant campus desk bulletin covering lighthearted college-life moments",
        "opening_hook": "ಕ್ಯಾಂಪಸ್ನಲ್ಲಿ ಹೊಸ ಸಂಚಲನ! Welcome to SOCH TAK Campus Desk with tonight's top friend update.",
    },
    "technology": {
        "label": "Technology",
        "tone": "Witty tech-desk bulletin covering everyday gadget and browser-tab comedy",
        "opening_hook": "Welcome to SOCH TAK Tech Desk, tracking high-bandwidth excuses and low-battery drama.",
    },
    "special_reports": {
        "label": "Special Reports",
        "tone": "In-depth prime-time documentary report",
        "opening_hook": "ವಿಶೇಷ ವರದಿ ಕೆಲವೇ ಕ್ಷಣಗಳಲ್ಲಿ! This is a SOCH TAK Special Report.",
    },
}


def _build_local_editorial_package(story: NewsStory) -> dict[str, Any]:
    dept_info = DEPARTMENT_TEMPLATES.get(story.department, DEPARTMENT_TEMPLATES["breaking_news"])
    friend = story.friend_display_name.strip()
    incident = story.incident_description.strip()
    location = story.location_description or "undisclosed hangout coordinates"
    when = story.incident_date or "recently"
    title_seed = story.title.strip() if story.title else f"The {friend} Incident"

    if story.department == "investigation":
        headline = f"{story.case_code}: THE {friend.upper()} FILE — {title_seed.upper()}"
    elif story.department == "sports":
        headline = f"CHAMPIONSHIP DESK: {friend.upper()} SETS NEW BENCHMARK IN '{title_seed.upper()}'"
    elif story.department == "weather":
        headline = f"FRIENDSHIP ADVISORY: HIGH EXCUSE PROBABILITY DETECTED AROUND {friend.upper()}"
    elif story.department == "debate":
        headline = f"PRIME TIME DEBATE: {title_seed.upper()} — WHAT REALLY HAPPENED?"
    elif story.department == "entertainment":
        headline = f"RED CARPET EXCLUSIVE: {friend.upper()} STEALS THE SPOTLIGHT IN {title_seed.upper()}"
    elif story.department == "special_reports":
        headline = f"FNN SPECIAL REPORT: INSIDE {title_seed.upper()} FEATURING {friend.upper()}"
    else:
        headline = f"BREAKING: {title_seed.upper()} — {friend.upper()} AT CENTER OF GROUP CHAT DEVELOPMENT"

    secondary_headline = (
        f"Supplied incident report from {location} ({when}) sparks prime-time coverage across FNN 24x7."
    )

    anchor_1 = (
        f"ನಮಸ್ಕಾರ, SOCH TAKಗೆ ಸ್ವಾಗತ! Good evening and welcome to SOCH TAK. {dept_info['opening_hook']} "
        f"ಈಗಿನ ಪ್ರಮುಖ ಸುದ್ದಿ centers on {friend}, following a submitted account from {location}. "
        f"According to the report submitted to our desk: {incident}"
    )

    anchor_2 = (
        f"That's right. While this report is strictly fictional comedy based solely on the user's supplied description, "
        f"our editorial desk notes that {friend}'s timing and decision-making in this incident have generated significant "
        f"discussion among observers. Let's bring in our field correspondent for on-the-ground context."
    )

    reporter = (
        f"Thank you from the studio. I am reporting with context on the incident reported at {location}. "
        f"Based strictly on the submitted description — '{incident}' — the timeline confirms that expectations and reality "
        f"diverged noticeably. No external witnesses are claimed beyond the submitted account, back to the desk."
    )

    discussion_topic = f"How should the friend group classify '{title_seed}' involving {friend}?"
    moderator_line = (
        f"Welcome to the FNN 24x7 panel. Tonight's topic: {discussion_topic} "
        f"Remember, we are commenting purely for comedy based on the supplied incident summary."
    )
    panelist_1 = (
        f"From a sympathetic perspective, anyone at {location} could run into unexpected delays or distractions. "
        f"Perhaps {friend} genuinely believed things were under control."
    )
    panelist_2 = (
        f"While that explanation is charitable, the submitted description clearly outlines what happened. "
        f"Our viewers will notice a classic pattern of friendship optimism colliding with reality."
    )

    closing = (
        f"ಇನ್ನಷ್ಟು ಸುದ್ದಿಗಾಗಿ SOCH TAK ವೀಕ್ಷಿಸಿ. And that wraps up our fictional comedy report on {friend}. "
        f"This is SOCH TAK — ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ! Good night."
    )

    ticker = (
        f"SOCH TAK ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ: {headline} +++ LOCATION: {location.upper()} +++ "
        f"FICTIONAL COMEDY REPORT • ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ! +++"
    )[:290]

    suggested_sequence = [
        {"segment_type": "channel_opening", "title": "FNN 24x7 Channel Opening", "duration_sec": 8, "layout_mode": "graphic_card"},
        {"segment_type": "anchor_intro", "title": "Main Anchor Introduction", "duration_sec": 30, "layout_mode": "pip_media"},
        {"segment_type": "breaking_report", "title": f"{dept_info['label']} Desk Update", "duration_sec": 30, "layout_mode": "presenter_full"},
        {"segment_type": "field_report", "title": "Field Reporter Coverage", "duration_sec": 30, "layout_mode": "pip_media"},
        {"segment_type": "discussion_panel", "title": "Newsroom Panel Discussion", "duration_sec": 45, "layout_mode": "split_panel"},
        {"segment_type": "anchor_closing", "title": "Final Anchor Conclusion", "duration_sec": 20, "layout_mode": "presenter_full"},
        {"segment_type": "channel_closing", "title": "FNN 24x7 Channel Closing", "duration_sec": 8, "layout_mode": "graphic_card"},
    ]

    full_article = (
        f"FNN 24×7 {dept_info['label'].upper()} ({location}) — A lighthearted fictional comedy bulletin tonight spotlights "
        f"{friend}, following a story submitted to our desk from {location} ({when}). "
        f"According to the user-supplied account: \"{incident}\" "
        f"While ordinary observers might view the episode as everyday friendship banter, the FNN 24×7 editorial team "
        f"framed the report with full prime-time broadcast gravity. "
        f"This article and its accompanying studio scripts are clearly labeled as fictional satire based strictly on "
        f"the submitted description, with zero fabricated real-world witnesses or evidence. "
        f"Human anchors and field reporters remain free to record optional live studio segments at any time, "
        f"while readers can immediately enjoy the published comedy report across FNN 24×7."
    )

    graphics_text = [
        f"LIVE DESK: {dept_info['label'].upper()}",
        f"SUBJECT: {friend.upper()}",
        f"LOCATION: {location.upper()}",
        "FNN 24×7 • FICTIONAL COMEDY REPORT",
    ]

    return {
        "ai_provider": "local_editorial_template",
        "headline": headline[:220],
        "secondary_headline": secondary_headline[:260],
        "category_label": dept_info["label"],
        "story_summary": f"Fictional comedy broadcast covering the submitted incident involving {friend}: {incident}",
        "full_article": full_article,
        "anchor_1_dialogue": anchor_1,
        "anchor_2_dialogue": anchor_2,
        "reporter_dialogue": reporter,
        "newsroom_discussion": {
            "topic": discussion_topic,
            "moderator_dialogue": moderator_line,
            "panelist_1_dialogue": panelist_1,
            "panelist_2_dialogue": panelist_2,
        },
        "interview_questions": [
            f"When the incident at {location} began unfolding, what was your first reaction?",
            f"In your view, did {friend} underestimate the timeline or embrace the chaos?",
            "What official friendship protocol would prevent a repeat of this headline?",
        ],
        "panelist_talking_points": [
            "Stick strictly to the submitted incident details without inventing real-world facts.",
            "Deliver humorous deadpan analysis as if covering a major geopolitical summit.",
            "Highlight the comedic contrast between the promise and the outcome.",
        ],
        "closing_statement": closing,
        "lower_third_captions": [
            {"title": headline[:70], "subtitle": f"FNN {dept_info['label'].upper()} | FICTIONAL COMEDY"},
            {"title": f"SUBJECT: {friend.upper()}", "subtitle": f"LOCATION: {location.upper()}"},
            {"title": "NEWSROOM PANEL", "subtitle": discussion_topic[:90]},
        ],
        "broadcast_graphics_text": graphics_text,
        "breaking_ticker": ticker,
        "video_segment_descriptions": [
            "Channel sting with FNN 24x7 red/navy broadcast open.",
            "Main Anchor delivers top-of-hour headline with optional picture-in-picture submitted media.",
            "Co-Anchor sets comedic context and introduces field report.",
            "Field Reporter stands by to summarize supplied incident timeline.",
            "Newsroom Panel exchanges structured comedic commentary.",
            "Main Anchor signs off with FNN tagline and comedy disclaimer.",
        ],
        "suggested_programme_sequence": suggested_sequence,
        "fact_vs_comedy_note": (
            f"SUPPLIED FACT BASIS: User submitted incident involving '{friend}' ({incident}). "
            "FICTIONAL COMEDY LAYER: Studio framing, anchor banter, ticker, and panel commentary are purely satirical."
        ),
    }


async def generate_editorial_package(story: NewsStory) -> dict[str, Any]:
    settings = get_settings()
    if not settings.is_ai_configured:
        return _build_local_editorial_package(story)

    prompt = (
        "You are an editorial comedy writer for FNN 24x7 (Friendship News Network), a fictional parody TV newsroom.\n"
        "RULES:\n"
        "1. NEVER invent real witnesses, evidence, or real-world allegations.\n"
        "2. Clearly base factual references ONLY on the user's supplied incident description.\n"
        "3. Keep tone deadpan professional TV newsroom satire, respectful, and non-defamatory.\n"
        "4. Output strict JSON with keys: headline, secondary_headline, category_label, story_summary, full_article, "
        "anchor_1_dialogue, anchor_2_dialogue, reporter_dialogue, newsroom_discussion (object with topic, "
        "moderator_dialogue, panelist_1_dialogue, panelist_2_dialogue), interview_questions (list of 3 strings), "
        "panelist_talking_points (list of 3 strings), closing_statement, lower_third_captions (list of {title, subtitle}), "
        "broadcast_graphics_text (list of strings), breaking_ticker, video_segment_descriptions (list), "
        "suggested_programme_sequence (list of {segment_type, title, duration_sec, layout_mode}), "
        "fact_vs_comedy_note.\n\n"
        f"Department: {story.department}\n"
        f"Friend Display Name: {story.friend_display_name}\n"
        f"Location: {story.location_description or 'Unspecified'}\n"
        f"Date: {story.incident_date or 'Unspecified'}\n"
        f"Title Suggestion: {story.title or 'None'}\n"
        f"Supplied Incident: {story.incident_description}\n"
        f"Additional Context: {story.additional_context or 'None'}\n"
    )

    try:
        base_url = settings.AI_BASE_URL.rstrip("/") or "https://api.openai.com/v1"
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{base_url}/chat/completions",
                headers={"Authorization": f"Bearer {settings.AI_API_KEY}"},
                json={
                    "model": settings.AI_MODEL,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": "Return valid JSON only."},
                        {"role": "user", "content": prompt},
                    ],
                },
            )
            resp.raise_for_status()
            data = resp.json()
            content = data["choices"][0]["message"]["content"]
            parsed = json.loads(content)
            parsed["ai_provider"] = f"{settings.AI_PROVIDER}:{settings.AI_MODEL}"
            return parsed
    except Exception:
        fallback = _build_local_editorial_package(story)
        fallback["ai_provider"] = "local_editorial_template_fallback"
        return fallback
