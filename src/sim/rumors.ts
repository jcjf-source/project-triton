import { findStation } from './systems';
import type { Rumor } from './types';

export type { Rumor };

const RUMORS: Record<string, Rumor[]> = {
  'low-harbor': [
    { who: 'Bartender', text: "First one's on the house if you haul rations to the Yard. They pay double out there and they still complain." },
    { who: 'Freight broker', text: 'Alloy from Cutter\'s Yard, coolant from Farrow. Run the loop, keep your shields up, retire before your knees go.' },
    { who: 'Lane tech', text: 'Pirates drop rocks on the main lane about halfway. Lane spits you out, they are waiting. Boost first, shoot second.' },
    { who: 'Retired lane tech', text: 'The Old Lane was the first ring we ever hung in Halden. Nobody asks what it was the first ring to. Go and take a proper reading of it some time.' },
    { who: 'Ada Wren, sublight pilot', text: 'Eleven years to get here from Verge. Everyone asks why I did not take the gate. Nobody stays for the answer.' },
  ],
  'cutters-yard': [
    { who: 'Foreman', text: 'Gate company buys a quarter of our alloy. Always replacing the inner ring. What wears out a ring nothing touches?' },
    { who: 'Cutter', text: 'Bandits hide in the south end of the field. If you see one rock moving the wrong way, it is not a rock.' },
    { who: 'Welder', text: 'Cut the drift and swing your nose round. Z on most boards. They never expect you flying backwards.' },
  ],
  'farrow-relay': [
    { who: 'Relay operator', text: 'We log every hail that comes through. Some nights there are more hails than ships.' },
    { who: 'Smuggler', text: 'Coolant is cheap here because the relay never runs hot. Ask them why. They will change the subject.' },
    { who: 'Gate inspector', text: 'The first gate test was out past Neptune. Project Triton. All hands lost, very sad, the plaque is lovely.' },
  ],
  'saint-brannoc': [
    { who: 'Nurse', text: 'Medicine is the one thing we have plenty of. Take it somewhere it helps.' },
    { who: 'Patient', text: 'They only admit frequent travellers here. Did they tell you that? How many are you on?' },
    { who: 'Orderly', text: 'Ward six is closed. It is not locked. It is just closed.' },
  ],
};

export function rumorsAt(station: string): Rumor[] {
  return [...(RUMORS[station] ?? []), ...(findStation(station)?.station.rumors ?? [])];
}
