# Build from the repository root so the image can take flights.json with it:
#   docker build -f backend/Dockerfile .

FROM python:3.14-slim AS build

COPY --from=ghcr.io/astral-sh/uv:0.13.6 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    UV_PROJECT_ENVIRONMENT=/opt/venv

WORKDIR /app
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev


FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH" \
    SKYPATH_SCHEDULE_FILE=/data/flights.json

RUN useradd --system --uid 1001 --no-create-home skypath

WORKDIR /app
COPY --from=build /opt/venv /opt/venv
COPY backend/app ./app
COPY flights.json /data/flights.json

USER skypath
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
