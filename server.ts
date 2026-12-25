import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { Resend } from 'resend';
import cron from 'node-cron';
import { geminiRouter } from './server/gemini';

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '25mb' }));

// Initialize Resend
// Note: Users need to provide this key in the environment variables (RESEND_API_KEY)
const resend = new Resend(process.env.RESEND_API_KEY || 're_dummy_key');

// API Routes
app.use('/api/gemini', geminiRouter);

app.post('/api/reminders/send', async (req, res) => {
  const { email, name, sessions } = req.body;
  
  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }

  try {
    const data = await resend.emails.send({
      from: 'Bac Tracker <onboarding@resend.dev>',
      to: email,
      subject: '📚 Ton programme de révision du jour - Bac Tracker',
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #4f46e5;">Salut ${name || 'l\'étudiant'},</h2>
          <p>C'est l'heure de réviser ! Voici un rappel pour tes sessions prévues aujourd'hui :</p>
          <ul style="background: #f8fafc; padding: 20px; border-radius: 12px; list-style-type: none;">
            ${sessions && sessions.length > 0 
              ? sessions.map((s: any) => `
                <li style="margin-bottom: 10px; padding-bottom: 10px; border-bottom: 1px solid #e2e8f0;">
                  <strong style="color: #0f172a;">${s.time}</strong> : ${s.title} <br/>
                  <span style="color: #64748b; font-size: 14px;">${s.subject} (${s.duration} min)</span>
                </li>`).join('') 
              : '<li>Aucune session prévue aujourd\'hui. Profites-en pour te reposer ou avancer sur d\'autres matières !</li>'}
          </ul>
          <p style="margin-top: 30px;">Bon courage pour tes révisions !<br>L'équipe <strong>Bac Tracker</strong></p>
        </div>
      `
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error("Resend error:", error);
    res.status(500).json({ error: 'Failed to send email' });
  }
});

// Daily Cron Job (runs every day at 08:00 AM)
cron.schedule('0 8 * * *', async () => {
  console.log('Running daily reminder cron job...');
  // Note: In a fully production app, we would initialize Firebase Admin SDK here
  // to fetch all users who opted-in for emails and have scheduled sessions for today,
  // then loop through them and send emails via Resend.
  console.log('Daily cron executed. (Firebase Admin setup required for bulk database reading).');
});

// Vite integration for development and production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
