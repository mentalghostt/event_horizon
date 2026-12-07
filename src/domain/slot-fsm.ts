import type { SlotState } from '../types.js';

const ALLOWED_TRANSITIONS: Readonly<Record<SlotState, readonly SlotState[]>> = {
  UNLOCKED: ['LOCKED_ENTERING', 'EXITING', 'RECOVERING', 'HALTED'],
  LOCKED_ENTERING: ['UNLOCKED', 'HEDGING', 'COOLDOWN', 'RECOVERING', 'HALTED'],
  HEDGING: ['UNLOCKED', 'IN_POSITION', 'COOLDOWN', 'RECOVERING', 'HALTED'],
  IN_POSITION: ['UNLOCKED', 'EXITING', 'RECOVERING', 'HALTED'],
  EXITING: ['UNLOCKED', 'COOLDOWN', 'RECOVERING', 'HALTED'],
  COOLDOWN: ['UNLOCKED', 'EXITING', 'RECOVERING', 'HALTED'],
  RECOVERING: ['UNLOCKED', 'IN_POSITION', 'EXITING', 'HALTED'],
  HALTED: ['RECOVERING'],
};

export function assertSlotTransition(from: SlotState, to: SlotState): void {
  if (!ALLOWED_TRANSITIONS[from].includes(to)) {
    throw new Error(`Недопустимый переход торгового слота: ${from} → ${to}.`);
  }
}

export class SlotFsm {
  #state: SlotState;

  constructor(initialState: SlotState = 'UNLOCKED') {
    this.#state = initialState;
  }

  get state(): SlotState {
    return this.#state;
  }

  transition(next: SlotState): void {
    assertSlotTransition(this.#state, next);
    this.#state = next;
  }
}
