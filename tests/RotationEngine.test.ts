import { describe, it, expect, beforeEach } from "vitest";
import { uintCV, principalCV, listCV } from "@stacks/transactions";

interface RotationSchedule {
  recipient: string;
  cycleNumber: number;
  expectedTimestamp: number;
  status: boolean;
}

interface MemberContributions {
  contributed: number;
  cyclesCompleted: number;
  penaltiesApplied: number;
  lastContribution: number;
}

interface CycleStatus {
  completed: boolean;
  totalContributed: number;
  distributed: boolean;
  disputeActive: boolean;
  votesForAdvance: number;
}

interface Dispute {
  description: string;
  votesYes: number;
  votesNo: number;
  thresholdMet: boolean;
  resolver: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class RotationEngineMock {
  state: {
    currentCycle: number;
    groupId: number;
    groupSize: number;
    contribAmount: number;
    cycleDuration: number;
    penaltyRate: number;
    votingThreshold: number;
    maxCycles: number;
    escrowContract: string | null;
    contributionVaultContract: string | null;
    repaymentHandlerContract: string | null;
    rotationSchedule: Map<number, RotationSchedule>;
    memberContributions: Map<string, MemberContributions>;
    cycleStatus: Map<number, CycleStatus>;
    disputes: Map<string, Dispute>;
  } = {
    currentCycle: 0,
    groupId: 0,
    groupSize: 0,
    contribAmount: 0,
    cycleDuration: 0,
    penaltyRate: 0,
    votingThreshold: 0,
    maxCycles: 100,
    escrowContract: null,
    contributionVaultContract: null,
    repaymentHandlerContract: null,
    rotationSchedule: new Map(),
    memberContributions: new Map(),
    cycleStatus: new Map(),
    disputes: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM";

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      currentCycle: 0,
      groupId: 0,
      groupSize: 0,
      contribAmount: 0,
      cycleDuration: 0,
      penaltyRate: 0,
      votingThreshold: 0,
      maxCycles: 100,
      escrowContract: null,
      contributionVaultContract: null,
      repaymentHandlerContract: null,
      rotationSchedule: new Map(),
      memberContributions: new Map(),
      cycleStatus: new Map(),
      disputes: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM";
  }

  getCurrentCycle(): Result<number> {
    return { ok: true, value: this.state.currentCycle };
  }

  getRotationSchedule(cycle: number): RotationSchedule | null {
    return this.state.rotationSchedule.get(cycle) || null;
  }

  getMemberContributions(member: string): MemberContributions | null {
    const key = `${this.state.groupId}-${member}`;
    return this.state.memberContributions.get(key) || null;
  }

  getCycleStatus(cycle: number): CycleStatus | null {
    return this.state.cycleStatus.get(cycle) || null;
  }

  getDisputes(cycle: number): Dispute | null {
    const key = `${cycle}-${this.state.groupId}`;
    return this.state.disputes.get(key) || null;
  }

  initializeRotationEngine(
    gid: number,
    size: number,
    amount: number,
    duration: number,
    penalty: number,
    threshold: number,
    escrow: string,
    vault: string,
    repayment: string,
    members: string[]
  ): Result<boolean> {
    if (this.state.currentCycle !== 0) return { ok: false, value: false };
    if (members.length >= size || size <= 0) return { ok: false, value: false };
    if (amount <= 0) return { ok: false, value: false };
    if (duration <= 0) return { ok: false, value: false };
    if (penalty > 100) return { ok: false, value: false };
    if (threshold <= 0 || threshold > 100) return { ok: false, value: false };
    this.state.groupId = gid;
    this.state.groupSize = size;
    this.state.contribAmount = amount;
    this.state.cycleDuration = duration;
    this.state.penaltyRate = penalty;
    this.state.votingThreshold = threshold;
    this.state.escrowContract = escrow;
    this.state.contributionVaultContract = vault;
    this.state.repaymentHandlerContract = repayment;
    this.state.currentCycle = 1;
    this.state.cycleStatus.set(0, {
      completed: false,
      totalContributed: 0,
      distributed: false,
      disputeActive: false,
      votesForAdvance: 0,
    });
    members.forEach((member, index) => {
      const cycleIndex = index;
      const expectedTs = this.blockHeight + duration * (index + 1);
      this.state.rotationSchedule.set(cycleIndex, {
        recipient: member,
        cycleNumber: cycleIndex,
        expectedTimestamp: expectedTs,
        status: false,
      });
      const memberKey = `${gid}-${member}`;
      this.state.memberContributions.set(memberKey, {
        contributed: 0,
        cyclesCompleted: 0,
        penaltiesApplied: 0,
        lastContribution: 0,
      });
    });
    return { ok: true, value: true };
  }

  advanceCycle(cycle: number): Result<boolean> {
    if (this.state.groupId === 0) return { ok: false, value: false };
    if (cycle !== this.state.currentCycle) return { ok: false, value: false };
    const status = this.getCycleStatus(cycle);
    if (!status || status.completed || this.blockHeight < (this.getRotationSchedule(cycle)?.expectedTimestamp || 0)) {
      return { ok: false, value: false };
    }
    const schedule = this.getRotationSchedule(cycle);
    if (!schedule) return { ok: false, value: false };
    const totalContrib = status.totalContributed;
    if (totalContrib <= 0) return { ok: false, value: false };
    this.state.rotationSchedule.set(cycle, { ...schedule, status: true });
    this.state.cycleStatus.set(cycle, { ...status, completed: true, distributed: true });
    this.state.currentCycle++;
    if (this.state.currentCycle >= this.state.maxCycles) {
      this.state.currentCycle = 0;
    }
    return { ok: true, value: true };
  }

  contributeToCycle(cycle: number, amount: number): Result<boolean> {
    if (this.state.groupId === 0) return { ok: false, value: false };
    if (cycle !== this.state.currentCycle) return { ok: false, value: false };
    if (amount !== this.state.contribAmount) return { ok: false, value: false };
    const key = `${this.state.groupId}-${this.caller}`;
    const existing = this.getMemberContributions(this.caller) || {
      contributed: 0,
      cyclesCompleted: 0,
      penaltiesApplied: 0,
      lastContribution: 0,
    };
    const newContrib = existing.contributed + amount;
    this.state.memberContributions.set(key, {
      ...existing,
      contributed: newContrib,
      lastContribution: this.blockHeight,
    });
    const cycleStat =
      this.getCycleStatus(cycle) || {
        completed: false,
        totalContributed: 0,
        distributed: false,
        disputeActive: false,
        votesForAdvance: 0,
      };
    this.state.cycleStatus.set(cycle, { ...cycleStat, totalContributed: cycleStat.totalContributed + amount });
    return { ok: true, value: true };
  }

  initiateDispute(cycle: number, description: string): Result<boolean> {
    if (this.state.groupId === 0) return { ok: false, value: false };
    const status = this.getCycleStatus(cycle);
    if (!status || status.disputeActive) return { ok: false, value: false };
    const key = `${cycle}-${this.state.groupId}`;
    this.state.disputes.set(key, {
      description,
      votesYes: 0,
      votesNo: 0,
      thresholdMet: false,
      resolver: this.caller,
    });
    this.state.cycleStatus.set(cycle, { ...status, disputeActive: true });
    return { ok: true, value: true };
  }

  voteOnDispute(cycle: number, vote: boolean): Result<boolean> {
    if (this.state.groupId === 0) return { ok: false, value: false };
    const key = `${cycle}-${this.state.groupId}`;
    const dispute = this.state.disputes.get(key);
    if (!dispute) return { ok: false, value: false };
    const newVotesYes = vote ? dispute.votesYes + 1 : dispute.votesYes;
    const newVotesNo = !vote ? dispute.votesNo + 1 : dispute.votesNo;
    const threshold = Math.floor((this.state.votingThreshold * this.state.groupSize) / 100);
    const met = newVotesYes > threshold || newVotesNo > threshold;
    this.state.disputes.set(key, {
      ...dispute,
      votesYes: newVotesYes,
      votesNo: newVotesNo,
      thresholdMet: met,
    });
    const cycleStat =
      this.getCycleStatus(cycle) || {
        completed: false,
        totalContributed: 0,
        distributed: false,
        disputeActive: true,
        votesForAdvance: 0,
      };
    if (met) {
      this.state.cycleStatus.set(cycle, { ...cycleStat, completed: true, distributed: true, disputeActive: false });
      return { ok: true, value: true };
    }
    return { ok: true, value: false };
  }

  applyDefaultPenalty(member: string, cycle: number): Result<boolean> {
    const contrib = this.getMemberContributions(member);
    if (!contrib) return { ok: false, value: false };
    const required = this.state.contribAmount * (cycle + 1);
    if (contrib.contributed < required) return { ok: false, value: false };
    if (this.state.penaltyRate > 100) return { ok: false, value: false };
    const penaltyAmount = Math.floor((contrib.contributed * this.state.penaltyRate) / 100);
    const key = `${this.state.groupId}-${member}`;
    this.state.memberContributions.set(key, {
      ...contrib,
      contributed: contrib.contributed - penaltyAmount,
      penaltiesApplied: contrib.penaltiesApplied + 1,
      lastContribution: this.blockHeight,
    });
    return { ok: true, value: true };
  }

  getNextRecipient(): Result<string> {
    const schedule = this.getRotationSchedule(this.state.currentCycle);
    return { ok: true, value: schedule?.recipient || this.caller };
  }

  resetCycle(cycle: number): Result<boolean> {
    if (this.caller !== this.state.escrowContract) return { ok: false, value: false };
    this.state.cycleStatus.set(cycle, {
      completed: false,
      totalContributed: 0,
      distributed: false,
      disputeActive: false,
      votesForAdvance: 0,
    });
    return { ok: true, value: true };
  }

  setMaxCycles(newMax: number): Result<boolean> {
    if (this.caller !== this.state.escrowContract) return { ok: false, value: false };
    if (newMax <= 0) return { ok: false, value: false };
    this.state.maxCycles = newMax;
    return { ok: true, value: true };
  }
}

describe("RotationEngine", () => {
  let contract: RotationEngineMock;

  beforeEach(() => {
    contract = new RotationEngineMock();
    contract.reset();
  });

  it("initializes rotation engine successfully", () => {
    const members = [
      "ST2CY5V39NHDPWSXMW9QDT3HC3DC0KS0SZTF7K0K4",
      "ST2JHG361ZXG51QTKY2NQCVBPPRRE2KZB1HR05NNC",
      "ST2NEB84ASENDXJ8HFK2FV6G24GD2ZYZT7Q0V9WMP",
    ];
    const result = contract.initializeRotationEngine(
      1,
      4,
      100,
      30,
      5,
      50,
      "ST2ESCROW",
      "ST2VAULT",
      "ST2REPAY",
      members
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.groupId).toBe(1);
    expect(contract.state.groupSize).toBe(4);
    expect(contract.state.contribAmount).toBe(100);
    expect(contract.state.currentCycle).toBe(1);
    expect(contract.state.rotationSchedule.get(0)?.recipient).toBe(members[0]);
    expect(contract.getMemberContributions(members[0])?.contributed).toBe(0);
  });

  it("rejects initialization if already processed", () => {
    const members = ["ST2CY5V39NHDPWSXMW9QDT3HC3DC0KS0SZTF7K0K4"];
    contract.initializeRotationEngine(1, 2, 100, 30, 5, 50, "ST2ESCROW", "ST2VAULT", "ST2REPAY", members);
    const result = contract.initializeRotationEngine(1, 2, 100, 30, 5, 50, "ST2ESCROW", "ST2VAULT", "ST2REPAY", members);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects invalid group size during initialization", () => {
    const members = [
      "ST2CY5V39NHDPWSXMW9QDT3HC3DC0KS0SZTF7K0K4",
      "ST2JHG361ZXG51QTKY2NQCVBPPRRE2KZB1HR05NNC",
    ];
    const result = contract.initializeRotationEngine(
      1,
      2,
      100,
      30,
      5,
      50,
      "ST2ESCROW",
      "ST2VAULT",
      "ST2REPAY",
      members
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects advancing cycle if not ready", () => {
    const members = ["ST2CY5V39NHDPWSXMW9QDT3HC3DC0KS0SZTF7K0K4"];
    contract.initializeRotationEngine(1, 2, 100, 30, 5, 50, "ST2ESCROW", "ST2VAULT", "ST2REPAY", members);
    const result = contract.advanceCycle(1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("contributes to cycle successfully", () => {
    const members = ["ST2CY5V39NHDPWSXMW9QDT3HC3DC0KS0SZTF7K0K4"];
    contract.initializeRotationEngine(1, 2, 100, 30, 5, 50, "ST2ESCROW", "ST2VAULT", "ST2REPAY", members);
    const result = contract.contributeToCycle(1, 100);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.getMemberContributions("ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM")?.contributed).toBe(100);
    expect(contract.getCycleStatus(1)?.totalContributed).toBe(100);
  });

  it("rejects contribution mismatch", () => {
    const members = ["ST2CY5V39NHDPWSXMW9QDT3HC3DC0KS0SZTF7K0K4"];
    contract.initializeRotationEngine(1, 2, 100, 30, 5, 50, "ST2ESCROW", "ST2VAULT", "ST2REPAY", members);
    const result = contract.contributeToCycle(1, 200);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects initiating dispute if already active", () => {
    const members = ["ST2CY5V39NHDPWSXMW9QDT3HC3DC0KS0SZTF7K0K4"];
    contract.initializeRotationEngine(1, 2, 100, 30, 5, 50, "ST2ESCROW", "ST2VAULT", "ST2REPAY", members);
    contract.initiateDispute(1, "Test");
    const result = contract.initiateDispute(1, "Another");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });


  it("resets cycle successfully by authorized caller", () => {
    const members = ["ST2CY5V39NHDPWSXMW9QDT3HC3DC0KS0SZTF7K0K4"];
    contract.initializeRotationEngine(
      1,
      2,
      100,
      30,
      5,
      50,
      "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
      "ST2VAULT",
      "ST2REPAY",
      members
    );
    const result = contract.resetCycle(1);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.getCycleStatus(1)?.completed).toBe(false);
  });

  it("rejects reset cycle by unauthorized caller", () => {
    const members = ["ST2CY5V39NHDPWSXMW9QDT3HC3DC0KS0SZTF7K0K4"];
    contract.initializeRotationEngine(1, 2, 100, 30, 5, 50, "ST2ESCROW", "ST2VAULT", "ST2REPAY", members);
    contract.caller = "ST3FAKE";
    const result = contract.resetCycle(1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets max cycles successfully", () => {
    const members = ["ST2CY5V39NHDPWSXMW9QDT3HC3DC0KS0SZTF7K0K4"];
    contract.initializeRotationEngine(
      1,
      2,
      100,
      30,
      5,
      50,
      "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
      "ST2VAULT",
      "ST2REPAY",
      members
    );
    const result = contract.setMaxCycles(200);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.maxCycles).toBe(200);
  });

  it("rejects advance cycle with insufficient contributions", () => {
    const members = ["ST2CY5V39NHDPWSXMW9QDT3HC3DC0KS0SZTF7K0K4"];
    contract.initializeRotationEngine(1, 2, 100, 30, 5, 50, "ST2ESCROW", "ST2VAULT", "ST2REPAY", members);
    contract.blockHeight = 31;
    const result = contract.advanceCycle(1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });
});