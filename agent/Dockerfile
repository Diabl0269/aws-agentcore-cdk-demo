FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && pip install --no-cache-dir uv

RUN useradd --create-home --shell /bin/bash agent
RUN chown -R agent:agent /app

COPY --chown=agent:agent pyproject.toml .

RUN UV_HTTP_TIMEOUT=120 uv pip install --system --no-cache .

COPY --chown=agent:agent . app_pkg/

ENV PYTHONPATH=/app
ENV PYTHONUNBUFFERED=1
ENV LOG_LEVEL=INFO

USER agent

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:8080/ping || exit 1

CMD ["opentelemetry-instrument", "python", "-m", "app_pkg.src.server"]
