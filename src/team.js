// The Highclere team: Claude leads, five doctors report to Claude. Papers are real Hugging Face papers, abstracts in ~/kizzy-ops/team/knowledge.
export const LEAD = { id: 'claude', name: 'Claude', title: 'Lead engineer', does: 'Plans the build, splits the work, checks every number, and answers to TJ.' };
export const TEAM = [
  { id: 'amara', name: 'Dr. Amara Okafor', title: 'Live response and turn-taking', agent: 'dr-amara', does: 'Duplex conversation loop, barge-in, the Rust runtime, and the computer-use tool gate.',
    papers: [['2503.04721', 'Full-Duplex-Bench: turn-taking in spoken dialogue models'], ['2610.08125', 'Conversation Is a Two-Body Problem: dyadic evaluation of full-duplex models']] },
  { id: 'imani', name: 'Dr. Imani Brooks', title: 'Voice and speech', agent: 'dr-imani', does: 'VoxCPM2, the Caramel-2 port to NVIDIA, voice tests and consented voices.',
    papers: [['2503.04724', 'LLMVoX: streaming text-to-speech for any LLM'], ['2609.08703', 'TontaubeV1: streaming TTS with hierarchical codec modeling']] },
  { id: 'zuri', name: 'Dr. Zuri Adeyemi', title: 'Film and diffusion', agent: 'dr-zuri', does: 'LTX video, Qwen image and edit, enhancers, identity LoRAs, SwarmUI display.',
    papers: [['2501.00103', 'LTX-Video: realtime video latent diffusion'], ['2601.03233', 'LTX-2: efficient joint audio-visual foundation model']] },
  { id: 'nia', name: 'Dr. Nia Washington', title: 'Mind, memory and benchmarks', agent: 'dr-nia', does: 'Small persona models, Eve and the staff, memory, and the benchmark suite.',
    papers: [['2311.00273', 'SoulChat: empathy and comfort through fine-tuning'], ['2511.03370', 'EQ-Negotiator: emotional personas for small language models']] },
  { id: 'sade', name: 'Dr. Sade Mensah', title: 'Servers, speed and security', agent: 'dr-sade', does: 'The rented GPU, lock-down, speed-ups, copying results back, cost and the destroy deadline.',
    papers: [['2505.19151', 'SRDiffusion: faster video diffusion by sketching then rendering'], ['2605.06892', 'Not All Tokens Need 40 Steps: heterogeneous step allocation']] },
];
export async function loadFeed() {
  const r = await fetch(`./team/feed.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error('feed not found');
  return r.json();
}
