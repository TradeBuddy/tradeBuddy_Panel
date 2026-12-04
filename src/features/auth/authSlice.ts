import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { clearStoredUser, clearToken, getRiskAcknowledged, getStoredUser, getToken, setRiskAcknowledged, setStoredUser, setToken } from "../../api/baseApi";
import type { AuthenticatedUser } from "../../api/types";

interface AuthState {
  user: AuthenticatedUser | null;
  isAuthenticated: boolean;
  riskAcknowledged: boolean;
}

const initialState: AuthState = {
  user: getStoredUser() as AuthenticatedUser | null,
  isAuthenticated: Boolean(getToken()),
  riskAcknowledged: getRiskAcknowledged(),
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    credentialsReceived: (
      state,
      action: PayloadAction<{ token: string; user: AuthenticatedUser }>
    ) => {
      setToken(action.payload.token);
      setStoredUser(action.payload.user);
      setRiskAcknowledged(action.payload.user.hasAcknowledgedRisk);
      state.user = action.payload.user;
      state.isAuthenticated = true;
      state.riskAcknowledged = action.payload.user.hasAcknowledgedRisk;
    },
    riskDisclaimerAccepted: (state) => {
      setRiskAcknowledged(true);
      state.riskAcknowledged = true;
      if (state.user) {
        state.user.hasAcknowledgedRisk = true;
        setStoredUser(state.user);
      }
    },
    loggedOut: (state) => {
      clearToken();
      clearStoredUser();
      setRiskAcknowledged(false);
      state.user = null;
      state.isAuthenticated = false;
      state.riskAcknowledged = false;
    },
  },
});

export const { credentialsReceived, riskDisclaimerAccepted, loggedOut } = authSlice.actions;
export default authSlice.reducer;
