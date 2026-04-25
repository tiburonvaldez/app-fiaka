import { create } from 'zustand';

import type { Household, HouseholdMemberWithUser } from '@fiaka/shared';

type HouseholdState = {
  currentHousehold: Household | null;
  members: HouseholdMemberWithUser[];
  isHouseholdContext: boolean;
  setCurrentHousehold: (household: Household | null) => void;
  setMembers: (members: HouseholdMemberWithUser[]) => void;
  setHouseholdContext: (isHousehold: boolean) => void;
};

export const useHouseholdStore = create<HouseholdState>((set) => ({
  currentHousehold: null,
  members: [],
  isHouseholdContext: false,
  setCurrentHousehold: (currentHousehold) => set({ currentHousehold }),
  setMembers: (members) => set({ members }),
  setHouseholdContext: (isHouseholdContext) => set({ isHouseholdContext }),
}));
