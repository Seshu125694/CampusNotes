from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(title="CampusNotes AI Service")


class SummarizeRequest(BaseModel):
    title: str
    content: str = ""


@app.get("/health")
def health():
    return {"status": "ok", "service": "campusnotes-python-ai"}


@app.post("/summarize")
def summarize(req: SummarizeRequest):
    sentences = [s.strip() for s in req.content.split(".") if s.strip()]
    summary = [f"Topic: {req.title}"] + [f"Key point: {s}." for s in sentences[:4]]
    return {
        "summary": summary,
        "mcqs": [
            {
                "question": f"What is the primary academic subject of '{req.title}'?",
                "options": [req.title, "Unrelated topic", "General trivia", "None"],
                "answerIndex": 0,
            }
        ],
    }
