import { GoogleGenerativeAI } from '@google/generative-ai';

const apiKey = process.env.GEMINI_API_KEY || '';
const genAI = apiKey ? new GoogleGenerativeAI(apiKey) : null;

export async function generatePreVisitSummary(symptoms) {
  const defaultFallback = {
    urgencyLevel: 'Medium',
    chiefComplaint: symptoms.length > 80 ? symptoms.slice(0, 77) + '...' : symptoms,
    suggestedQuestions: [
      'What is the likely cause of these symptoms?',
      'Are there any red-flag symptoms I should watch out for?',
      'What are the next steps in diagnosing or treating this condition?',
    ],
  };

  if (!genAI) {
    console.warn('Gemini API key is not configured. Using fallback pre-visit summary.');
    return defaultFallback;
  }

  try {
    const model = genAI.getGenerativeModel({
      model: 'gemini-1.5-flash',
      generationConfig: { responseMimeType: 'application/json' },
    });

    const prompt = `
      Analyse these symptoms and return a JSON object with:
      1. "urgencyLevel": either "Low", "Medium", or "High"
      2. "chiefComplaint": a short, professional description of the chief complaint
      3. "suggestedQuestions": an array of exactly three relevant questions for the doctor to ask the patient during their visit

      Symptoms: ${symptoms}

      Output JSON format:
      {
        "urgencyLevel": "Low" | "Medium" | "High",
        "chiefComplaint": "string",
        "suggestedQuestions": ["string", "string", "string"]
      }
    `;

    const result = await model.generateContent(prompt);
    const text = result.response.text();
    const parsed = JSON.parse(text);

    if (
      ['Low', 'Medium', 'High'].includes(parsed.urgencyLevel) &&
      typeof parsed.chiefComplaint === 'string' &&
      Array.isArray(parsed.suggestedQuestions)
    ) {
      return {
        urgencyLevel: parsed.urgencyLevel,
        chiefComplaint: parsed.chiefComplaint,
        suggestedQuestions: parsed.suggestedQuestions.slice(0, 3),
      };
    }

    return defaultFallback;
  } catch (error) {
    console.error('Error generating pre-visit summary from Gemini:', error);
    return defaultFallback;
  }
}

export async function generatePostVisitSummary(clinicalNotes, prescription) {
  const defaultFallback = `
    Post-Visit Summary:
    
    Clinical Notes:
    ${clinicalNotes}
    
    Prescription:
    ${prescription}
    
    Please take all medications as scheduled and follow up with the clinic if symptoms persist or worsen.
  `.trim();

  if (!genAI) {
    console.warn('Gemini API key is not configured. Using fallback post-visit summary.');
    return defaultFallback;
  }

  try {
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

    const prompt = `
      Convert these clinical notes and prescription details into a patient-friendly summary. 
      The summary should be written in clear, encouraging, layperson-friendly language, and must include:
      1. A simplified explanation of the diagnosis or clinical notes.
      2. A clear medication schedule showing when and how to take each prescribed item.
      3. Practical follow-up steps and instructions on when to seek urgent care.

      Clinical Notes:
      ${clinicalNotes}

      Prescription:
      ${prescription}

      Make it highly readable and professionally formatted (use bullet points or headers if appropriate).
    `;

    const result = await model.generateContent(prompt);
    const text = result.response.text();
    return text.trim();
  } catch (error) {
    console.error('Error generating post-visit summary from Gemini:', error);
    return defaultFallback;
  }
}
