FROM python:3.12-slim

WORKDIR /app

# Install system dependencies for XGBoost / numpy
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc g++ libgomp1 curl \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY app/ ./app/
# Create directories for models and data
RUN mkdir -p /app/models /app/data

# Default: run the FastAPI service
ENV MODEL_DIR=/app/models
ENV PYTHONPATH=/app

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]
