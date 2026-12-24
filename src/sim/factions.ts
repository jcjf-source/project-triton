export interface FactionDef {
  id: string;
  name: string;
  /** HUD and map colour. */
  color: string;
  blurb: string;
}

const list: FactionDef[] = [
  { id: 'halden-compact', name: 'Halden Freight Compact', color: '#e0a040', blurb: 'Haulers, brokers and dockworkers who decided they could run the place better themselves. Mostly they can.' },
  { id: 'verge-free', name: 'Verge Free Stations', color: '#8a86e0', blurb: 'A handful of stations that signed nothing and answer to no one. They look after each other because nobody else will.' },
  { id: 'sol-directorate', name: 'Sol Directorate', color: '#4fa8ff', blurb: 'The government of the home system and its navy. Keeps the gates outside Neptune and does not discuss why.' },
  { id: 'corvane-guild', name: 'Corvane Mining Guild', color: '#ff7a4a', blurb: 'Miners who own their own rocks. Pay is good, the lungs go early, and the vote is one cutter, one voice.' },
  { id: 'free-captains', name: 'Brackwater Free Captains', color: '#9aff7a', blurb: 'Pirates, smugglers and people between jobs. They have a code. It changes.' },
  { id: 'hearth-coop', name: 'Hearth Cooperative', color: '#ffc070', blurb: 'Farmers and fishers who feed half the lanes. Slow to anger, and they remember who paid late.' },
  { id: 'isolde-combine', name: 'Isolde Combine', color: '#c8b8ff', blurb: 'Banks, insurers and the gate franchise. Everything in Isolde is owned, including the view.' },
  { id: 'glasswing-institute', name: 'Glasswing Institute', color: '#bfe8ff', blurb: 'Scientists in the cold, watching stars and, lately, watching the gates.' },
  { id: 'lammas-meeting', name: 'Lammas Meeting', color: '#f0d080', blurb: 'Descendants of a sublight crew. They decide everything by sitting quietly until someone is sure.' },
  { id: 'the-spares', name: 'The Spares', color: '#ff8fa0', blurb: 'People with somebody else\'s name. They look after their own, all of whom are technically somebody else.' },
  { id: 'unclaimed', name: 'Unclaimed', color: '#7a7a8a', blurb: 'Nobody holds it. Nobody wants to.' },
];

export const FACTIONS: Record<string, FactionDef> = Object.fromEntries(list.map((f) => [f.id, f]));
