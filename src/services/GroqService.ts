import { ValidationError } from '../logic/PushUpFSM';

const GROQ_API_KEY = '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';
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

export class GroqService {
  private lastCallTime: number = 0;
  private cooldownMs: number = 6000; // 6 seconds cooldown to avoid spamming the user and the API
  private currentCue: string = 'Welcome! Let\'s get those reps in.';
  private isLoading: boolean = false;

  public async getCoachingCue(error: ValidationError, reps: number): Promise<string> {
    const now = Date.now();
    
    // Ignore NONE error calls
    if (error === 'NONE') {
      return this.currentCue;
    }

    // Cooldown check
    if (now - this.lastCallTime < this.cooldownMs || this.isLoading) {
      return this.currentCue;
    }

    this.isLoading = true;
    this.lastCallTime = now;

    try {
      let errorDesc = '';
      switch (error) {
        case 'BACK_ARCHED':
          errorDesc = 'their back is arched (sagging hips or butt high in the air)';
          break;
        case 'SHORT_RANGE':
          errorDesc = 'doing shallow push-ups (not going deep enough, half reps)';
          break;
        case 'LOW_CONFIDENCE':
          errorDesc = 'stepping out of the camera view or moving too fast';
          break;
        case 'NOT_HORIZONTAL':
          errorDesc = 'trying to cheat by standing completely vertically/upright and waving their hands to trigger reps instead of actually getting on the floor';
          break;
        default:
          errorDesc = 'losing balance';
      }

      const response = await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${GROQ_API_KEY}`
        },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          messages: [
            {
              role: 'system',
              content: 'You are a comedic, sarcastic, yet supportive AI fitness coach. The user is doing push-ups. Roast their form error with a single-sentence snappy cue, but keep them motivated to try again. Keep it under 15 words.'
            },
            {
              role: 'user',
              content: `The user has completed ${reps} reps, but just made a form error: ${errorDesc}. What is your coaching cue?`
            }
          ],
          max_tokens: 45,
          temperature: 0.8
        })
      });

      if (!response.ok) {
        throw new Error(`Groq API Error: ${response.statusText}`);
      }

      const data = await response.json();
      const cue = data.choices[0]?.message?.content?.trim() || 'Keep pushing!';
      this.currentCue = cue.replace(/"/g, ''); // strip quotes
    } catch (e) {
      console.error('Error fetching Groq cue:', e);
      // Fallback cues
      if (error === 'BACK_ARCHED') this.currentCue = "Keep that core tight, don't sag!";
      if (error === 'SHORT_RANGE') this.currentCue = "Nose to the floor! No half reps allowed.";
      if (error === 'LOW_CONFIDENCE') this.currentCue = "I can't see you, stand in the frame.";
      if (error === 'NOT_HORIZONTAL') this.currentCue = "Nice try, vertical hero. Get on the floor!";
    } finally {
      this.isLoading = false;
    }

    return this.currentCue;
  }

  public getCurrentCue(): string {
    return this.currentCue;
  }
}
