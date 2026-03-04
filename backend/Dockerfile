FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Expose the API port
EXPOSE 8000

# Optional: volume for sqlite so data persists
VOLUME /app/data

# Initializing db would be ideal inside the app but main.py handles it on startup
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
