export interface PresenterProfile {
  id: string;
  user_id: string;
  display_name: string;
  profile_photo_url?: string | null;
  primary_role: string;
  roles_supported: string[];
  bio: string;
  experience_notes: string;
  is_available: boolean;
  approval_status: "approved" | "pending" | "suspended" | string;
  total_recordings_count: number;
}

export interface User {
  id: string;
  email: string;
  username: string;
  full_name: string;
  is_active: boolean;
  roles: string[];
  presenter_profile?: PresenterProfile | null;
  created_at: string;
}

export interface AuthTokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  user: User;
}

export interface NewsCategory {
  id: string;
  slug: string;
  name: string;
  department_code: string;
  description: string;
  badge_color: string;
  default_template?: string;
  is_active?: boolean;
}

export interface StoryMedia {
  id: string;
  media_type: "image" | "video" | string;
  original_filename: string;
  mime_type: string;
  file_size_bytes: number;
  signed_url: string;
  caption?: string | null;
  created_at: string;
}

export interface NewsScript {
  id: string;
  story_id: string;
  ai_provider: string;
  status: "draft" | "under_review" | "approved" | string;
  current_version_number: number;
  headline: string;
  secondary_headline: string;
  category_label: string;
  story_summary: string;
  full_article?: string;
  anchor_1_dialogue: string;
  anchor_2_dialogue: string;
  reporter_dialogue: string;
  newsroom_discussion: {
    topic?: string;
    moderator_dialogue?: string;
    panelist_1_dialogue?: string;
    panelist_2_dialogue?: string;
  };
  interview_questions: string[];
  panelist_talking_points: string[];
  closing_statement: string;
  lower_third_captions: { title: string; subtitle: string }[];
  broadcast_graphics_text?: string[];
  breaking_ticker: string;
  video_segment_descriptions: string[];
  suggested_programme_sequence: {
    segment_type: string;
    title: string;
    duration_sec: number;
    layout_mode: string;
  }[];
  fact_vs_comedy_note: string;
  approved_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TimelineStage {
  stage_code: string;
  label: string;
  order: number;
  state: "completed" | "in_progress" | "pending" | "skipped";
}

export interface ProductionTimeline {
  current_stage: string;
  current_stage_label: string;
  progress_percent: number;
  stages: TimelineStage[];
  assigned_people: {
    presenter_id: string;
    display_name: string;
    role_name: string;
    status: string;
    deadline_at?: string | null;
  }[];
}

export interface BreakingVoiceSegment {
  id: string;
  segment_key: string;
  slot_order: number;
  title: string;
  time_window_label: string;
  expected_duration_sec: number;
  effective_duration_sec: number;
  voice_role: string;
  presenter_id?: string | null;
  presenter_name: string;
  script_kn: string;
  script_en: string;
  script_hi: string;
  script_mixed: string;
  active_language: string;
  source_mode: string;
  audio_url?: string | null;
  audio_filename?: string | null;
  audio_mime_type?: string | null;
  file_size_bytes: number;
  raw_duration_sec?: number | null;
  trim_start_sec: number;
  trim_end_sec?: number | null;
  volume_gain: number;
  sync_offset_sec: number;
  footage_url?: string | null;
  footage_filename?: string | null;
  footage_media_type?: string | null;
  recording_status: string;
}

export interface BreakingAudioTrack {
  id: string;
  track_type: string;
  title: string;
  source_kind: string;
  audio_url: string;
  original_filename: string;
  mime_type: string;
  file_size_bytes: number;
  duration_sec: number;
  volume: number;
  start_time_sec: number;
  end_time_sec?: number | null;
  fade_in_sec: number;
  fade_out_sec: number;
  is_enabled: boolean;
}

export interface BreakingProductionBreakdown {
  script_status: string;
  voice_status: string;
  footage_status: string;
  has_any_human_voice: boolean;
  completed_voice_slots: number;
  total_voice_slots: number;
  segment_statuses: {
    segment_key: string;
    slot_order: number;
    label: string;
    title: string;
    status_text: string;
    completed: boolean;
    start_sec: number;
    duration_sec: number;
  }[];
  missing_requirements: string[];
  total_timeline_duration_sec: number;
  available_roles: string[];
}

export interface BreakingPackageDetail {
  id: string;
  preferred_language: string;
  urgency_level: string;
  production_status: string;
  video_title?: string | null;
  short_intro?: string | null;
  female_anchor_script?: string | null;
  closing_announcement?: string | null;
  anchor_name?: string | null;
  presenter_name?: string | null;
  reporter_name?: string | null;
  lower_third_override?: string | null;
  target_resolution?: string;
  target_fps?: number;
  story_audio_url?: string | null;
  story_audio_status: string;
  has_genuine_human_audio: boolean;
  voice_segments?: BreakingVoiceSegment[];
  audio_tracks?: BreakingAudioTrack[];
  production_breakdown?: BreakingProductionBreakdown;
  assembled_video_url?: string | null;
  assembled_video_download_url?: string | null;
  assembled_thumbnail_url?: string | null;
  assembled_duration_sec?: number | null;
  assembled_resolution?: string | null;
  render_progress_percent?: number;
  render_current_step?: string | null;
  render_error_message?: string | null;
}

export interface NewsStory {
  id: string;
  case_code: string;
  author_id: string;
  title?: string | null;
  friend_display_name: string;
  incident_description: string;
  department: string;
  category_slug: string;
  category_name: string;
  broadcast_format: string;
  incident_date?: string | null;
  location_description?: string | null;
  additional_context?: string | null;
  preferred_duration_sec: number;
  presenter_preferences?: string | null;
  department_metadata: Record<string, unknown>;
  workflow_stage: string;
  status_notes?: string | null;
  is_featured: boolean;
  published_by_id?: string | null;
  published_by_name?: string | null;
  published_at?: string | null;
  published_broadcast_slug?: string | null;
  media_items: StoryMedia[];
  latest_script?: NewsScript | null;
  programme_id?: string | null;
  breaking_package?: BreakingPackageDetail | null;
  timeline?: ProductionTimeline | null;
  comments?: { id: string; target_type: string; body: string; is_internal: boolean; created_at: string }[];
  created_at: string;
  updated_at: string;
}

export interface RecordingReview {
  id: string;
  reviewer_id: string;
  decision: string;
  notes: string;
  created_at: string;
}

export interface Recording {
  id: string;
  assignment_id: string;
  presenter_id: string;
  version_number: number;
  source_mode: string;
  original_filename: string;
  mime_type: string;
  file_size_bytes: number;
  duration_sec?: number | null;
  status: string;
  is_selected_for_broadcast: boolean;
  is_locked: boolean;
  signed_url: string;
  reviews: RecordingReview[];
  created_at: string;
}

export interface PresenterAssignment {
  id: string;
  programme_id: string;
  programme_title: string;
  department: string;
  segment_id: string;
  segment_title: string;
  segment_type: string;
  presenter_id: string;
  presenter_name: string;
  role_name: string;
  recording_instructions: string;
  script_text: string;
  expected_duration_sec: number;
  deadline_at?: string | null;
  status: string;
  is_locked: boolean;
  recordings: Recording[];
  created_at: string;
}

export interface ProgrammeSegment {
  id: string;
  segment_type: string;
  title: string;
  sequence_order: number;
  duration_sec: number;
  layout_mode: string;
  lower_third_title: string;
  lower_third_subtitle: string;
  script_excerpt: string;
  media_asset_id?: string | null;
  is_mandatory: boolean;
  is_omitted: boolean;
  omission_reason?: string | null;
  assignment?: PresenterAssignment | null;
}

export interface RenderJob {
  id: string;
  programme_id: string;
  render_profile: string;
  status: "queued" | "processing" | "completed" | "failed" | string;
  progress_percent: number;
  current_step: string;
  output_url?: string | null;
  thumbnail_url?: string | null;
  output_duration_sec?: number | null;
  output_resolution?: string | null;
  render_log: string[];
  error_message?: string | null;
  created_at: string;
  completed_at?: string | null;
}

export interface FinalBroadcast {
  id: string;
  programme_id: string;
  slug: string;
  headline: string;
  description: string;
  category_slug: string;
  category_name: string;
  video_url: string;
  download_url?: string | null;
  thumbnail_url?: string | null;
  duration_sec: number;
  presenter_credits: string[];
  fiction_disclaimer: string;
  allow_download: boolean;
  is_published: boolean;
  view_count: number;
  download_count: number;
  published_at?: string | null;
}

export interface Programme {
  id: string;
  story_id: string;
  title: string;
  template_code: string;
  status: string;
  ticker_text: string;
  background_music_level: number;
  target_resolution: string;
  is_broadcast_approved: boolean;
  approved_at?: string | null;
  render_readiness: {
    ready: boolean;
    missing_segments: string[];
    pending_segments: string[];
    approved_count: number;
    mandatory_count: number;
  };
  segments: ProgrammeSegment[];
  discussion_session?: {
    id: string;
    topic: string;
    recording_mode: "individual" | "group";
    shared_recording_id?: string | null;
    moderator_instructions: string;
    participants: {
      id: string;
      presenter_id: string;
      assignment_id?: string | null;
      panel_role: string;
      speaking_order: number;
      dialogue_prompt: string;
      questions_to_answer: string[];
      recording_instructions: string;
    }[];
  } | null;
  render_jobs: RenderJob[];
  final_broadcast?: FinalBroadcast | null;
  story?: NewsStory | null;
}

export interface NotificationItem {
  id: string;
  event_type: string;
  title: string;
  message: string;
  link_url?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface IndividualNewsItem {
  id: string;
  news_code: string;
  student_id: string;
  student_name: string;
  linked_story_id?: string | null;
  linked_programme_id?: string | null;
  published_broadcast_slug?: string | null;
  headline: string;
  secondary_headline: string;
  department: string;
  programme_format: string;
  incident_description: string;
  article: string;
  anchor_1_script: string;
  anchor_2_script: string;
  reporter_script: string;
  discussion_script: {
    topic?: string;
    moderator_dialogue?: string;
    panelist_1_dialogue?: string;
    panelist_2_dialogue?: string;
  };
  discussion_questions: string[];
  ticker_text: string;
  final_verdict: string;
  approval_status: string;
  production_status: string;
  generation_variant: number;
  assignments_summary: {
    assignment_id: string;
    segment_id: string;
    segment_type: string;
    segment_title: string;
    presenter_id: string;
    presenter_name: string;
    role_name: string;
    status: string;
    is_locked: boolean;
  }[];
  created_at: string;
  updated_at: string;
}
