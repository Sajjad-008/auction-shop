import type { GatewayOutcome } from "../../db/types.js";

export interface GatewayVerification {
  status: "pending" | "succeeded" | "failed";
  amount: number;
}

export interface PaymentGateway {
  readonly name: string;
  createPayment(input: {
    amount: number;
    reference: string;
  }): Promise<{ gatewayReference: string; paymentUrl: string }>;
  verify(gatewayReference: string): Promise<GatewayVerification | undefined>;
}

export interface SimulatedGatewayStore {
  getGatewayState(
    reference: string,
  ): Promise<{ outcome: GatewayOutcome | null; amount: number } | undefined>;
  setGatewayOutcome(reference: string, outcome: GatewayOutcome): Promise<void>;
}

export interface SimulatedGateway extends PaymentGateway {
  record(reference: string, outcome: GatewayOutcome): Promise<void>;
}

export const createSimulatedGateway = (
  store: SimulatedGatewayStore,
): SimulatedGateway => ({
  name: "simulated",

  async createPayment({ reference }) {
    return { gatewayReference: reference, paymentUrl: `/pay/${reference}` };
  },

  async verify(reference) {
    const state = await store.getGatewayState(reference);
    if (!state) return undefined;
    if (state.outcome === null)
      return { status: "pending", amount: state.amount };
    return {
      status: state.outcome === "success" ? "succeeded" : "failed",
      amount: state.amount,
    };
  },

  async record(reference, outcome) {
    await store.setGatewayOutcome(reference, outcome);
  },
});
