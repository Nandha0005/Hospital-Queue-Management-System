import twilio from 'twilio';

const NOTIFICATIONS_ENABLED = process.env.NOTIFICATIONS_ENABLED === 'true';

export interface WaitingPatientInfo {
  tokenNumber: number;
  name: string;
  phone?: string;
}

async function sendSmsWithRetry(
  phone: string,
  tokenNumber: number,
  body: string,
  maxRetries = 2
): Promise<void> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID!;
  const authToken = process.env.TWILIO_AUTH_TOKEN!;
  const twilioPhone = process.env.TWILIO_PHONE_NUMBER!;
  const client = twilio(accountSid, authToken);

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    try {
      await client.messages.create({ to: phone, from: twilioPhone, body });
      return;
    } catch (error) {
      console.error({ tokenNumber, attempt, error });
      if (attempt <= maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
      }
    }
  }
}

export async function checkAndNotify(
  _sessionId: string,
  waitingPatients: WaitingPatientInfo[],
  _avgMinutes: number
): Promise<void> {
  if (!NOTIFICATIONS_ENABLED) return;

  for (let i = 0; i < waitingPatients.length; i++) {
    const position = i + 1;
    const patient = waitingPatients[i];
    if (position <= 3 && patient.phone) {
      const body = `Your token #${patient.tokenNumber} is coming up soon. Please proceed to the clinic.`;
      sendSmsWithRetry(patient.phone, patient.tokenNumber, body).catch(() => {});
    }
  }
}
