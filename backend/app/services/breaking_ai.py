from __future__ import annotations

import json
from typing import Any
import httpx

from app.core.config import get_settings
from app.models.news import NewsStory


def build_local_breaking_package(
    story: NewsStory,
    *,
    preferred_language: str = "kn-en",
    urgency_level: str = "urgent",
) -> dict[str, Any]:
    friend = story.friend_display_name.strip()
    incident = story.incident_description.strip()
    location = story.location_description or "campus desk"
    when = story.incident_date or "today"
    title_seed = story.title.strip() if story.title else f"{friend} Sparks Breaking Campus Buzz"

    if preferred_language == "kn":
        headline = f"ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ: {title_seed} — {friend} ಕುರಿತು ವಿಶೇಷ ವರದಿ!"
        secondary_headline = f"{location} ನಿಂದ ಬಂದಿರುವ ಹಾಸ್ಯಮಯ ಸ್ನೇಹ ಸುದ್ದಿ (Fictional Comedy)."
        short_intro = (
            f"ನಮಸ್ಕಾರ! SOCH TAKಗೆ ಸ್ವಾಗತ. ಇದೀಗ ಬಂದಿರುವ ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ! "
            f"ನಮ್ಮ ಸ್ನೇಹಿತರ ವಲಯದಲ್ಲಿ ನಡೆದಿರುವ ಒಂದು ಕುತೂಹಲಕಾರಿ ಘಟನೆಯ ಕುರಿತು ಸಂಪೂರ್ಣ ವರದಿ ಇಲ್ಲಿದೆ."
        )
        female_anchor_script = (
            f"ನಮಸ್ಕಾರ! SOCH TAKಗೆ ಸ್ವಾಗತ. ಇದೀಗ ಬಂದಿರುವ ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ! "
            f"{location} ನಲ್ಲಿ ನಡೆದ ಒಂದು ಹಾಸ್ಯಮಯ ಕಲ್ಪಿತ ಘಟನೆಯಲ್ಲಿ {friend} ಕೇಂದ್ರಬಿಂದುವಾಗಿದ್ದಾರೆ. "
            f"ಬಳಕೆದಾರರು ನೀಡಿರುವ ವಿವರದ ಪ್ರಕಾರ: {incident} "
            f"ಈ ಕುರಿತು ಸಂಪೂರ್ಣ ದೃಶ್ಯಗಳು ಹಾಗೂ ವರದಿಯನ್ನು ಈಗ ನೋಡೋಣ. "
            f"ಇದು ಕೇವಲ ಮನರಂಜನೆಗಾಗಿ ರಚಿಸಲಾದ ಕಲ್ಪಿತ ಹಾಸ್ಯ ವರದಿ ಎಂದು ಗಮನಿಸಿ."
        )
        closing = (
            f"ಇನ್ನಷ್ಟು ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿಗಾಗಿ SOCH TAK ವೀಕ್ಷಿಸಿ! {friend} ಕುರಿತ ಈ ಹಾಸ್ಯ ವರದಿ ಇಲ್ಲಿಗೆ ಮುಕ್ತಾಯವಾಗುತ್ತದೆ. "
            f"ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ!"
        )
        ticker = f"ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ: {headline} +++ ಸ್ಥಳ: {location} +++ ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ! (FICTIONAL COMEDY) +++"
    elif preferred_language == "hi":
        headline = f"ब्रेकिंग न्यूज़: {title_seed} — {friend} से जुड़ी ताज़ा कॉमेडी रिपोर्ट!"
        secondary_headline = f"{location} ({when}) से भेजी गई काल्पनिक फ्रेंडशिप खबर।"
        short_intro = (
            "नमस्कार! SOCH TAK में आपका स्वागत है। इस वक्त की बड़ी ब्रेकिंग न्यूज़! "
            "दोस्तों के बीच हुई एक मजेदार घटना की पूरी रिपोर्ट अब आपके सामने है।"
        )
        female_anchor_script = (
            f"नमस्कार, आप देख रहे हैं SOCH TAK। इस वक्त एक बड़ी ब्रेकिंग खबर आ रही है। "
            f"{location} में हुई इस काल्पनिक कॉमेडी घटना के केंद्र में {friend} हैं। "
            f"भेजे गए विवरण के अनुसार: {incident} "
            f"आइए देखते हैं इस घटना से जुड़े दृश्य और तस्वीरें। यह पूरी तरह से मनोरंजन के लिए काल्पनिक रिपोर्ट है।"
        )
        closing = (
            f"और ताज़ा खबरों के लिए देखते रहिए SOCH TAK। {friend} पर यह कॉमेडी रिपोर्ट यहीं समाप्त होती है। धन्यवाद!"
        )
        ticker = f"SOCH TAK ब्रेकिंग न्यूज़: {headline} +++ स्थान: {location} +++ काल्पनिक कॉमेडी रिपोर्ट +++"
    elif preferred_language == "en":
        headline = f"BREAKING NEWS: {title_seed} — Latest Update Involving {friend}"
        secondary_headline = f"Submitted report from {location} ({when}) sparks prime-time comedy coverage on SOCH TAK."
        short_intro = (
            "Good evening. You are watching SOCH TAK. We have breaking news coming in. "
            "Here is a closer look at the latest development from our friendship newsroom."
        )
        female_anchor_script = (
            f"Good evening. You are watching SOCH TAK. We have breaking news coming in from {location}. "
            f"Tonight's report centers on {friend}. According strictly to the submitted account: {incident} "
            f"Let us take a closer look at the photographs and clips shared with our desk. "
            f"As always, this is a fictional comedy broadcast created purely for friendly entertainment."
        )
        closing = (
            f"Thank you for watching SOCH TAK. We will continue tracking lighthearted friend headlines. "
            f"Your story, our report — good night!"
        )
        ticker = f"SOCH TAK BREAKING NEWS: {headline} +++ LOCATION: {location.upper()} +++ FICTIONAL COMEDY REPORT +++"
    else:
        # kn-en mixed Indian TV news style
        headline = f"ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ: {title_seed} — {friend} Spotlight on SOCH TAK!"
        secondary_headline = f"ಕ್ಯಾಂಪಸ್ನಲ್ಲಿ ಹೊಸ ಸಂಚಲನ! Report from {location} ({when}) — Fictional Comedy."
        short_intro = (
            "ನಮಸ್ಕಾರ! SOCH TAKಗೆ ಸ್ವಾಗತ. ಇದೀಗ ಬಂದಿರುವ ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ! "
            "Here is a closer look at an amusing friendship update from our desk."
        )
        female_anchor_script = (
            f"ನಮಸ್ಕಾರ! SOCH TAKಗೆ ಸ್ವಾಗತ. ಇದೀಗ ಬಂದಿರುವ ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ! "
            f"In a lighthearted fictional comedy report from {location}, {friend} has sparked friendly discussion. "
            f"According to the user's submitted account: {incident} "
            f"ಈಗ ದೃಶ್ಯಗಳನ್ನು ನೋಡೋಣ — let's review the media sent to our studio. "
            f"Remember, this bulletin is purely fictional satire with zero real-world allegations."
        )
        closing = (
            f"ಇನ್ನಷ್ಟು ಸುದ್ದಿಗಾಗಿ SOCH TAK ವೀಕ್ಷಿಸಿ! That concludes our breaking comedy report on {friend}. "
            f"ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ!"
        )
        ticker = f"SOCH TAK ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ: {headline} +++ LOCATION: {location.upper()} +++ ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ! +++"

    media_list = [m for m in (story.media_items or []) if not m.is_deleted]
    suggested_media_seq = [
        {
            "media_id": m.id,
            "media_type": m.media_type,
            "filename": m.original_filename,
            "scene": "SCENE 3 – MAIN INCIDENT COVERAGE" if idx == 0 else "SCENE 4 – SUPPORTING REPORT",
            "caption": m.caption or f"Supplied visual #{idx + 1} ({location})",
            "duration_sec": 6,
        }
        for idx, m in enumerate(media_list)
    ]

    supporting_segments = [
        f"Visual Evidence Review ({location}): Presenting supplied photos and clips strictly as submitted.",
        f"Editorial Context ({urgency_level.upper()}): Fictional comedy spotlight involving {friend}; no unverified witnesses claimed.",
    ]

    full_article = (
        f"SOCH TAK BREAKING DESK ({location}) — {short_intro} "
        f"Tonight's fictional comedy dispatch focuses on {friend}. Based solely on the user-supplied description ({when}): "
        f"\"{incident}\" "
        f"Our editorial desk has organized the submitted photographs and clips into a structured 6-scene television news "
        f"bulletin ready for genuine human female anchor voice narration. "
        f"No real-world evidence, quotes, or allegations are invented beyond the submitted description. "
        f"{closing}"
    )

    lower_thirds = [
        f"SOCH TAK BREAKING | {headline[:65]}",
        f"SUBJECT: {friend.upper()} | {location.upper()}",
        "FEMALE ANCHOR DESK | FICTIONAL COMEDY REPORT",
    ]

    return {
        "ai_provider": "local_breaking_editorial",
        "headline": headline[:220],
        "secondary_headline": secondary_headline[:260],
        "short_intro": short_intro,
        "full_article": full_article,
        "female_anchor_script": female_anchor_script,
        "supporting_narration_segments": supporting_segments,
        "closing_announcement": closing,
        "breaking_ticker": ticker[:300],
        "video_title": f"SOCH TAK Breaking: {title_seed}"[:220],
        "broadcast_graphics_text": lower_thirds,
        "suggested_media_sequence": suggested_media_seq,
        "suggested_duration_sec": max(30, 22 + len(media_list) * 6),
        "anchor_2_dialogue": supporting_segments[0],
        "reporter_dialogue": supporting_segments[1],
        "newsroom_discussion": {
            "topic": f"Breaking Comedy Desk: {title_seed}",
            "moderator_dialogue": short_intro,
            "panelist_1_dialogue": supporting_segments[0],
            "panelist_2_dialogue": supporting_segments[1],
        },
        "interview_questions": [
            f"What was the funniest detail in {friend}'s submitted moment at {location}?",
            "How should the friend group commemorate this headline?",
            "What advice would SOCH TAK's comedy desk offer next time?",
        ],
        "panelist_talking_points": supporting_segments,
        "lower_third_captions": [
            {"title": headline[:70], "subtitle": "SOCH TAK ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ • FICTIONAL COMEDY"},
            {"title": f"SUBJECT: {friend.upper()}", "subtitle": f"LOCATION: {location.upper()}"},
        ],
        "video_segment_descriptions": [
            "SCENE 1 – Breaking News Opening",
            "SCENE 2 – Female Anchor Introduction",
            "SCENE 3 – Main Incident Coverage",
            "SCENE 4 – Supporting Report",
            "SCENE 5 – Final News Summary",
            "SCENE 6 – SOCH TAK Closing",
        ],
        "suggested_programme_sequence": [
            {"segment_type": "channel_opening", "title": "SCENE 1 – Breaking News Opening", "duration_sec": 5, "layout_mode": "graphic_card"},
            {"segment_type": "anchor_intro", "title": "SCENE 2 – Female Anchor Introduction", "duration_sec": 8, "layout_mode": "presenter_full"},
            {"segment_type": "media_insert", "title": "SCENE 3 – Main Incident Coverage", "duration_sec": 10, "layout_mode": "fullscreen_media"},
            {"segment_type": "field_report", "title": "SCENE 4 – Supporting Report", "duration_sec": 8, "layout_mode": "pip_media"},
            {"segment_type": "anchor_closing", "title": "SCENE 5 – Final News Summary", "duration_sec": 6, "layout_mode": "presenter_full"},
            {"segment_type": "channel_closing", "title": "SCENE 6 – Closing", "duration_sec": 5, "layout_mode": "graphic_card"},
        ],
        "fact_vs_comedy_note": (
            f"SUPPLIED BASIS: '{incident}'. FICTIONAL COMEDY SATIRE: Never invent events, quotes, or allegations."
        ),
    }


async def generate_breaking_news_package(
    story: NewsStory,
    *,
    preferred_language: str = "kn-en",
    urgency_level: str = "urgent",
) -> dict[str, Any]:
    settings = get_settings()
    base = build_local_breaking_package(story, preferred_language=preferred_language, urgency_level=urgency_level)
    if not settings.is_ai_configured:
        return base

    prompt = (
        "Prepare a fictional comedy Indian TV Breaking News script package for SOCH TAK (ಸೋಚ್ ಟಕ್).\n"
        f"Language preference: {preferred_language}. Urgency: {urgency_level}.\n"
        "RULES: NEVER invent factual evidence, quotes, or witnesses. Base facts strictly on the user's description. "
        "Label clearly as harmless fictional comedy. Return JSON with keys: headline, secondary_headline, short_intro, "
        "full_article, female_anchor_script, supporting_narration_segments (list), closing_announcement, breaking_ticker, "
        "video_title, broadcast_graphics_text (list).\n\n"
        f"Friend: {story.friend_display_name}\n"
        f"Location: {story.location_description or 'Campus'}\n"
        f"Incident: {story.incident_description}\n"
    )
    try:
        base_url = settings.AI_BASE_URL.rstrip("/") or "https://api.openai.com/v1"
        async with httpx.AsyncClient(timeout=25.0) as client:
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
            parsed = json.loads(resp.json()["choices"][0]["message"]["content"])
            base.update({k: v for k, v in parsed.items() if v})
            base["ai_provider"] = f"{settings.AI_PROVIDER}:{settings.AI_MODEL}"
            return base
    except Exception:
        return base


VOICE_ROLE_OPTIONS = [
    "Main Female Anchor",
    "Co-Anchor",
    "Field Reporter",
    "News Presenter",
    "Panel Discussion Moderator",
    "Guest Presenter",
    "Final Voice-over Artist",
]


def build_five_voice_segments(
    story: NewsStory,
    *,
    preferred_language: str = "kn-en",
    urgency_level: str = "urgent",
) -> list[dict[str, Any]]:
    """Build the 5 independent Breaking News voice-slot scripts in Kannada, English, Hindi & Mixed."""
    friend = story.friend_display_name.strip()
    incident = story.incident_description.strip()
    location = (story.location_description or "Campus News Desk").strip()

    return [
        {
            "segment_key": "anchor_intro",
            "slot_order": 1,
            "title": "Segment 1: 0–6 Seconds – Main Anchor",
            "time_window_label": "0–6 Seconds",
            "expected_duration_sec": 6.0,
            "voice_role": "Main Female Anchor",
            "presenter_name": "Ananya Rao",
            "active_language": preferred_language,
            "script_kn": f"ನಮಸ್ಕಾರ! ಇಂದಿನ ಅತ್ಯಂತ ದೊಡ್ಡ ಸುದ್ದಿ! ಸ್ನೇಹಿತರ ಗುಂಪಿನಲ್ಲಿ ಮತ್ತೊಂದು ಭಾರೀ ಘಟನೆ — ಕೇಂದ್ರಬಿಂದುವಿನಲ್ಲಿ {friend}!",
            "script_en": f"Good evening! Breaking news just arriving at our desk: {friend} is at the center of our top comedy bulletin!",
            "script_hi": f"नमस्कार! इस वक्त की सबसे बड़ी ब्रेकिंग न्यूज़! दोस्तों के बीच मचे हंगामे के केंद्र में हैं {friend}!",
            "script_mixed": f"ನಮಸ್ಕಾರ! ಇಂದಿನ ಅತ್ಯಂತ ದೊಡ್ಡ ಸುದ್ದಿ! Breaking news coming in right now involving {friend} at {location}!",
        },
        {
            "segment_key": "breaking_incident",
            "slot_order": 2,
            "title": "Segment 2: 6–12 Seconds – Breaking Incident",
            "time_window_label": "6–12 Seconds",
            "expected_duration_sec": 6.0,
            "voice_role": "Main Female Anchor",
            "presenter_name": "Ananya Rao",
            "active_language": preferred_language,
            "script_kn": f"ಬಳಕೆದಾರರು ಕಳುಹಿಸಿದ ವರದಿಯ ಪ್ರಕಾರ: {incident}",
            "script_en": f"According strictly to the submitted report from {location}: {incident}",
            "script_hi": f"{location} से प्राप्त विवरण के अनुसार: {incident}",
            "script_mixed": f"ಇಗೋ ಘಟನೆಯ ವಿವರ ({urgency_level.upper()}): {incident}",
        },
        {
            "segment_key": "field_reporter",
            "slot_order": 3,
            "title": "Segment 3: 12–19 Seconds – Field Reporter",
            "time_window_label": "12–19 Seconds",
            "expected_duration_sec": 7.0,
            "voice_role": "Field Reporter",
            "presenter_name": "Kavya Shetty",
            "active_language": preferred_language,
            "script_kn": f"{location} ನಿಂದ ನೇರ ವರದಿ: ಇಲ್ಲಿನ ದೃಶ್ಯಗಳು ಹಾಗೂ ಸ್ನೇಹಿತರ ಪ್ರತಿಕ್ರಿಯೆಗಳು ಸೋಚ್ ಟಕ್ ಕ್ಯಾಮೆರಾದಲ್ಲಿ ಸೆರೆಯಾಗಿವೆ.",
            "script_en": f"Reporting live from {location}: We are reviewing the submitted photographs and clips involving {friend}. Back to the studio!",
            "script_hi": f"{location} से सीधी रिपोर्ट: इस काल्पनिक कॉमेडी घटना के दृश्य अब हमारी स्क्रीन पर हैं। स्टूडियो लौटते हैं!",
            "script_mixed": f"Live from {location}: {friend} ಕುರಿತ ದೃಶ್ಯಗಳನ್ನು ನೀವೀಗ ಪರದೆಯ ಮೇಲೆ ನೋಡುತ್ತಿದ್ದೀರಿ. Over to studio!",
        },
        {
            "segment_key": "platform_intro",
            "slot_order": 4,
            "title": "Segment 4: 19–25 Seconds – Anchor Introduces SOCH TAK",
            "time_window_label": "19–25 Seconds",
            "expected_duration_sec": 6.0,
            "voice_role": "Main Female Anchor",
            "presenter_name": "Ananya Rao",
            "active_language": preferred_language,
            "script_kn": "ಇದು SOCH TAK — ಸ್ನೇಹಿತರ ಸುದ್ದಿಗೆ ಹೊಸ ವೇದಿಕೆ! ನಿಮ್ಮ ಸ್ನೇಹಿತರ ಹಾಸ್ಯಮಯ ಕಥೆಗಳನ್ನು ಸುದ್ದಿಯ ರೂಪದಲ್ಲಿ ನೋಡಿ.",
            "script_en": "You are watching SOCH TAK — Every Friend Has a Story, Every Story Makes Headlines, delivered purely as lighthearted comedy.",
            "script_hi": "आप देख रहे हैं SOCH TAK — दोस्तों की मज़ेदार कहानियों का सबसे भरोसेमंद कॉमेडी न्यूज़ मंच!",
            "script_mixed": "ಇದು SOCH TAK – ಸೋಚ್ ಟಕ್! ಸ್ನೇಹಿತರ ಸುದ್ದಿಗೆ ಹೊಸ ವೇದಿಕೆ, exclusively crafted for lighthearted comedy.",
        },
        {
            "segment_key": "final_voiceover",
            "slot_order": 5,
            "title": "Segment 5: 25–30 Seconds – Final Voice-over",
            "time_window_label": "25–30 Seconds",
            "expected_duration_sec": 5.0,
            "voice_role": "Final Voice-over Artist",
            "presenter_name": "Ananya Rao",
            "active_language": preferred_language,
            "script_kn": "ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ! ಇನ್ನಷ್ಟು ಬ್ರೇಕಿಂಗ್ ಕಥೆಗಳಿಗಾಗಿ SOCH TAK ನೋಡುತ್ತಿರಿ!",
            "script_en": "Your story, our report! Subscribe and keep watching SOCH TAK for your next breaking friendship headline!",
            "script_hi": "आपकी खबर, हमारी रिपोर्ट! ताज़ा ब्रेकिंग न्यूज़ के लिए देखते रहिए SOCH TAK!",
            "script_mixed": "ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ! Stay tuned to SOCH TAK — Where Your Friends Make Headlines!",
        },
    ]
