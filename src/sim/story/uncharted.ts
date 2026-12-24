/*
 * ############################  SPOILERS  ############################
 * What people say in the hidden systems. See hidden.ts.
 * ####################################################################
 */
import type { Beat } from '../campaign';

export const UNCHARTED_BEATS: Beat[] = [
  { id: 'lammas-first', on: 'jump', at: 'lammas', lines: [{ who: 'Firstfoot watch', text: "The gate's lit. Meeting, the gate is lit. ...Whoever you are, come in slowly. There are children at the windows." }] },
  { id: 'lammas-number', on: 'dock', at: 'firstfoot', minAct: 2, lines: [{ who: 'Gate warden', text: "We ask gate people for a number as well as a name. So we know which of you to expect. {jumps}? Sit down, love. You must be so tired. All of you." }] },
  { id: 'undertow-first', on: 'jump', at: 'undertow', lines: [{ who: 'Harbour watch', text: "{callsign}? You're already... no. You're the other one. All right. Berth's open. Nobody here will ask which." }] },
  { id: 'undertow-berth', on: 'dock', at: 'second-berth', minAct: 2, lines: [{ who: 'Harbour master', text: "There's a door down the hall with your name on it. We painted it when you started jumping. No, it's empty. It's only so it's ready." }] },
  { id: 'windfall-first', on: 'jump', at: 'windfall', lines: [{ who: 'The Graft, automated', text: 'Inbound ship, {callsign}. Registry matches row nine. Are you delivering, or collecting?' }] },
  { id: 'windfall-graft', on: 'dock', at: 'the-graft', minAct: 2, lines: [{ who: 'Night warden', text: "Row nine, seat {jumps}. We kept it warm. Please don't sit in it." }] },
  { id: 'lm-sail', on: 'landmark', at: 'lammas-sail', minAct: 2, lines: [{ who: 'Sail tender, automated', text: 'Souls aboard at departure, three hundred and twelve. Souls aboard at arrival, three hundred and forty. All accounted for. Nobody waiting.' }] },
  { id: 'lm-roll-call', on: 'landmark', at: 'undertow-roll-call', minAct: 2, lines: [{ who: 'Roll Call buoy', text: 'Present, {callsign}. Present, {callsign}. Present, {callsign}. Skipping ahead. {jumps} present.' }] },
  { id: 'lm-first-ferry', on: 'landmark', at: 'undertow-first-ferry', minAct: 2, lines: [{ who: 'Ferry beacon, both halves', text: 'Registry {callsign}. Registry {callsign}. One hull, two halves, one name. Nobody is to fly her home.' }] },
  { id: 'lm-orchard', on: 'landmark', at: 'windfall-orchard', minAct: 2, lines: [{ who: 'Pruning drone', text: 'New growth, row nine. Callsign {callsign}. Do not pick. Not ripe. Not ripe. Not ripe.' }] },
];
