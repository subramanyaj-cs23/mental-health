from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
import database
import gemini_service
import csv
import os

# Initialize FastAPI app
# https://fastapi.tiangolo.com/tutorial/first-steps/
app = FastAPI(title="Mental Balance API")

# Setup CORS
# https://fastapi.tiangolo.com/tutorial/cors/
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize database on startup
@app.on_event("startup")
def startup_event():
    database.init_db()

class VentRequest(BaseModel):
    vent: str

class QA(BaseModel):
    question: str
    answer: str

class AssessRequest(BaseModel):
    vent: str
    qa_list: List[QA]
    reflection: str

class BoardPostRequest(BaseModel):
    original_vent: str
    category: str
    stress_level: str
    summary: str

class ReplyRequest(BaseModel):
    post_id: int
    content: str

@app.post("/api/vent")
async def submit_vent(req: VentRequest):
    result = gemini_service.analyze_vent(req.vent)
    if not result:
        raise HTTPException(status_code=500, detail="Failed to analyze vent")
    return result

@app.post("/api/assess")
async def assess_state(req: AssessRequest):
    # Convert QA Pydantic models to dicts
    qa_dicts = [{"question": qa.question, "answer": qa.answer} for qa in req.qa_list]
    
    result = gemini_service.final_assessment(req.vent, qa_dicts, req.reflection)
    if not result:
        raise HTTPException(status_code=500, detail="Failed to generate assessment")
        
    severity = result.get("severity", "").lower()
    if severity == "high":
        counsellors = []
        csv_path = os.path.join(os.path.dirname(__file__), "counsellors.csv")
        try:
            with open(csv_path, mode='r', encoding='utf-8') as f:
                reader = csv.DictReader(f)
                for row in reader:
                    counsellors.append(row)
                    if len(counsellors) >= 6:
                        break
        except Exception as e:
            print("Could not read counsellors:", e)
        
        result["counsellors"] = counsellors
        
    # Log the category for "You Are Not Alone"
    category = result.get("emotional_category", "Unknown")
    conn = database.get_db_connection()
    cursor = conn.cursor()
    cursor.execute("INSERT INTO reports (category) VALUES (?)", (category,))
    conn.commit()
    conn.close()
    
    return result

@app.post("/api/board")
async def create_board_post(req: BoardPostRequest):
    # Optional logic: The posts are already summarized by AI, so they should be safe, 
    # but we can do an extra check if needed. We assume summary is safe here.
    conn = database.get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO posts (original_vent, category, stress_level, summary) VALUES (?, ?, ?, ?)",
        (req.original_vent, req.category, req.stress_level, req.summary)
    )
    conn.commit()
    post_id = cursor.lastrowid
    conn.close()
    
    return {"message": "Post created successfully", "post_id": post_id}

@app.get("/api/board")
async def get_board_posts():
    conn = database.get_db_connection()
    cursor = conn.cursor()
    
    # Get recent posts
    cursor.execute("SELECT * FROM posts ORDER BY created_at DESC LIMIT 50")
    posts = [dict(row) for row in cursor.fetchall()]
    
    # Get replies for these posts
    for post in posts:
        cursor.execute("SELECT * FROM replies WHERE post_id = ? ORDER BY created_at ASC", (post['id'],))
        post['replies'] = [dict(row) for row in cursor.fetchall()]
        
    conn.close()
    return {"posts": posts}

@app.post("/api/board/reply")
async def post_reply(req: ReplyRequest):
    is_safe = gemini_service.moderate_post(req.content)
    if not is_safe:
        raise HTTPException(status_code=400, detail="Content violates community guidelines")
        
    conn = database.get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO replies (post_id, content) VALUES (?, ?)",
        (req.post_id, req.content)
    )
    conn.commit()
    conn.close()
    
    return {"message": "Reply posted successfully"}

@app.get("/api/stats")
async def get_stats():
    conn = database.get_db_connection()
    cursor = conn.cursor()
    
    # Simple stat: group users by category
    cursor.execute("SELECT category, COUNT(*) as count FROM reports GROUP BY category ORDER BY count DESC LIMIT 5")
    stats = [{"category": row["category"], "count": row["count"]} for row in cursor.fetchall()]
    
    cursor.execute("SELECT COUNT(*) as total FROM reports")
    total = cursor.fetchone()["total"]
    
    conn.close()
    
    return {
        "total_reports": total,
        "categories": stats
    }
