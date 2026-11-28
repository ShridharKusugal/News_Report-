from app.services.video_renderer import execute_render_job
from app.workers.celery_app import celery_app


@celery_app.task(name="fnn.render_programme")
def render_programme_task(render_job_id: str) -> str:
    execute_render_job(render_job_id)
    return render_job_id
