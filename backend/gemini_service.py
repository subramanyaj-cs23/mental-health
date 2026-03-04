import os
import json
import google.generativeai as genai
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

# https://ai.google.dev/api/python/google/generativeai/configure
genai.configure(api_key=os.environ.get("GEMINI_API_KEY", "DUMMY_KEY_FOR_TESTING"))

# https://ai.google.dev/api/python/google/generativeai/GenerativeModel
model = genai.GenerativeModel('gemini-2.5-flash')

def analyze_vent(vent_text: str):
    prompt = f"""
    You are an empathetic, non-diagnostic mental health AI assistant.
    A student has shared the following vent: "{vent_text}"
    
    Analyze this vent and return exactly a JSON object. Do not return markdown, only the raw JSON string.
    The JSON object must have this structure:
    {{
        "emotional_classification": "A short category name (e.g. Academic Stress, Burnout, Loneliness)",
        "questions": [
            {{
                "question": "A multiple choice question contextually relevant to the vent",
                "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
                "is_burnout_indicator": false
            }}
        ]
    }}
    
    Constraints:
    - Generate EXACTLY 6 questions.
    - Each question must have EXACTLY 4 options.
    - EXACTLY 2 questions must have "is_burnout_indicator": true to help detect burnout likelihood.
    - The questions should be gentle and reflective.
    """
    
    # https://ai.google.dev/api/python/google/generativeai/GenerativeModel#generate_content
    response = model.generate_content(prompt)
    
    try:
        # Clean potential markdown wrapping
        text = response.text.strip()
        if text.startswith("```json"):
            text = text[7:]
        if text.startswith("```"):
            text = text[3:]
        if text.endswith("```"):
            text = text[:-3]
        
        return json.loads(text.strip())
    except Exception as e:
        print(f"Error parse JSON from Gemini: {e}")
        return None

def final_assessment(vent_text: str, questions_and_answers: list, reflection: str):
    qa_formatted = "\n".join([f"Q: {qa['question']}\nA: {qa['answer']}" for qa in questions_and_answers])
    
    prompt = f"""
    You are an empathetic, non-diagnostic mental health AI assistant.
    
    Student's original vent: "{vent_text}"
    
    Student's answers to reflective questions:
    {qa_formatted}
    
    Student's reflection on the main reason they feel this way: "{reflection}"
    
    Analyze the above and return exactly a JSON object. Do not return markdown, only the raw JSON string.
    The JSON object must have this structure:
    {{
        "severity": "low | medium | high",
        "burnout_likelihood": "low | medium | high",
        "emotional_category": "A descriptive category (e.g., Academic Stress, Burnout, Anxiety)",
        "supportive_advice": "A gentle, supportive paragraph of advice",
        "recommended_actions": ["Action 1", "Action 2"],
        "vent_summary": "A 1-sentence safe summary of the vent to optionally share on an anonymous board"
    }}
    
    Constraints:
    - If severity is high, the recommended_actions MUST include suggestions to seek external/professional help or crisis resources.
    - Do not diagnose mental illnesses. Focus on feelings and situational stress.
    """
    
    response = model.generate_content(prompt)
    try:
        text = response.text.strip()
        if text.startswith("```json"):
            text = text[7:]
        if text.startswith("```"):
            text = text[3:]
        if text.endswith("```"):
            text = text[:-3]
        
        return json.loads(text.strip())
    except Exception as e:
        print(f"Error parse JSON from Gemini: {e}")
        return None

def moderate_post(content: str):
    prompt = f"""
    Check if the following text contains harmful content, self-harm, explicit language, or abuse:
    "{content}"
    
    Return a single word: "SAFE" or "UNSAFE".
    """
    response = model.generate_content(prompt)
    return response.text.strip().upper() == "SAFE"
