import Groq from 'groq-sdk';
import { neon } from '@neondatabase/serverless';

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const sql = neon(process.env.DATABASE_URL!);

export async function POST(req: Request) {
  const { prompt, userId } = await req.json();

  // 1. Call Groq for inference
  const completion = await groq.chat.completions.create({
    messages: [{ role: 'user', content: prompt }],
    model: 'llama-3.3-70b-versatile',
  });

  const reply = completion.choices[0]?.message?.content || '';

  // 2. Save the interaction to Neon Postgres
  await sql`
    INSERT INTO chat_history (user_id, prompt, response)
    VALUES (${userId}, ${prompt}, ${reply})
  `;

  return Response.json({ reply });
}
