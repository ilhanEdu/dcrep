/**
 * Server-side gate for the voice assistant: it's only mounted for signed-in users
 * (the agent has nothing to say to an anonymous visitor — its whole value is the
 * caller's own standings) and only when LiveKit is actually configured, so a local
 * checkout without keys renders no dead button.
 */

import { getSession } from '@/lib/session';
import { VoiceAssistant } from './VoiceAssistant';

export async function VoiceDock() {
  const configured =
    !!process.env.NEXT_PUBLIC_LIVEKIT_URL &&
    !!process.env.LIVEKIT_API_KEY &&
    !!process.env.LIVEKIT_API_SECRET;
  if (!configured) return null;

  const session = await getSession();
  if (!session?.user?.id) return null;

  return <VoiceAssistant />;
}
