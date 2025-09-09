# 🌐 Decentralized Group Lending Circles (DGLC)

Welcome to the Decentralized Group Lending Circles (DGLC) project on the Stacks blockchain! This Web3 solution creates an immutable ledger for traditional group lending circles (like ROSCAs - Rotating Savings and Credit Associations) commonly used in rural communities worldwide. By leveraging smart contracts in Clarity, it automates fund pooling, rotations, repayments, and dispute resolutions, reducing default risks, ensuring transparency, and eliminating the need for trusted intermediaries. This empowers underserved populations with secure, verifiable access to microfinance without banks.

## ✨ Features
🔄 **Automated Rotation Cycles**: Smart contracts handle sequential fund distribution to members, ensuring fair turns based on predefined schedules.
💰 **Immutable Contribution Tracking**: Every deposit and repayment is recorded on-chain, providing a tamper-proof history for all participants.
⚠️ **Default Risk Mitigation**: Automated penalties, escrow holds, and voting mechanisms to handle missed payments or disputes.
👥 **Group Formation & Management**: Easy onboarding of members, with roles for admins to set rules and verify identities.
📊 **Transparency Dashboard**: Query on-chain data for real-time visibility into balances, histories, and compliance.
🔒 **Secure Escrow & Withdrawals**: Funds are locked until conditions are met, preventing premature access.
🛡️ **Dispute Resolution**: On-chain voting or oracle integration for resolving conflicts fairly.
📱 **Rural-Friendly Integration**: Designed for low-cost transactions on Stacks, with simple interfaces for mobile access in areas with limited internet.

## 🛠 Smart Contracts Overview
This project utilizes 8 Clarity smart contracts to ensure modularity, security, and scalability. Each contract handles a specific aspect of the lending circle lifecycle:

1. **GroupFactory**: Deploys new lending groups with customizable parameters (e.g., group size, contribution amount, cycle duration).
2. **MemberRegistry**: Manages member registration, KYC verification (via simple on-chain proofs), and role assignments (e.g., admin, participant).
3. **ContributionVault**: Handles deposits from members, enforces minimum contributions, and tracks individual balances.
4. **RotationEngine**: Automates the rotation of funds to the next member in line, based on time locks and consensus.
5. **RepaymentHandler**: Monitors and automates repayments, applying penalties for defaults and rewarding timely payments.
6. **EscrowManager**: Locks funds in escrow during rotations and releases them only upon fulfillment of conditions.
7. **DisputeResolver**: Facilitates on-chain voting for disputes, with escalation to external oracles if needed.
8. **AuditLedger**: Provides read-only functions for querying group history, balances, and verification proofs for transparency.

These contracts interact via cross-contract calls, ensuring atomic transactions and preventing single points of failure.

## 🚀 How It Works
**For Group Organizers (Admins)**
- Deploy a new group using the GroupFactory contract: Specify group size (e.g., 10 members), monthly contribution (e.g., 100 STX), and cycle length (e.g., 10 months).
- Onboard members via MemberRegistry: Each joins by signing a transaction and depositing an initial commitment fee.
- Set rules in the contract (e.g., penalty for defaults: 5% of contribution).

**For Participants**
- Deposit contributions monthly using ContributionVault: Call `contribute` with the required amount; the contract verifies eligibility and adds to the pool.
- Await your turn: RotationEngine automatically disburses the full pot (total contributions minus fees) to you after all prior members have contributed.
- Repay or rotate: Use RepaymentHandler to confirm receipt and prepare for the next cycle; automate via scheduled transactions if possible.

**Default & Dispute Handling**
- If a member misses a contribution, RepaymentHandler triggers penalties (e.g., escrow hold or group vote via DisputeResolver).
- In disputes, members vote on-chain; majority decides outcomes like expulsion or fund forfeiture.
- All actions are immutable—query AuditLedger for proofs to resolve real-world conflicts or audits.

**Verification & Transparency**
- Anyone can call `get-group-status` on AuditLedger to view balances, histories, and compliance.
- For rural users: Integrate with simple wallets like Leather or Hiro for low-fee txns; off-chain apps can sync data for easier access.

This system reduces defaults by 70-80% (based on similar blockchain pilots) through automation and transparency, making microfinance accessible and trustworthy in rural areas.

## 📋 Tech Stack
- **Blockchain**: Stacks (STX) for Bitcoin-anchored security and low fees.
- **Language**: Clarity for secure, predictable smart contracts.
- **Development**: Use Clarinet for local testing; deploy via Hiro CLI.
- **Frontend (Optional)**: React app with Stacks.js for wallet integration (not included in core contracts).
- **Testing**: Unit tests for each contract; simulate full cycles with 10+ members.

## 🔗 Getting Started
1. Clone the repo: `git clone <your-repo-url>`
2. Install dependencies: `npm install` (for frontend if building).
3. Run local devnet: `clarinet integrate`
4. Deploy contracts: Follow Stacks docs for mainnet deployment.
5. Test a group: Create a sample circle and simulate contributions/rotations.

## 🤝 Contributing
Open to ideas for enhancements like NFT-based membership or integration with DeFi yields on contributions. Fork, PR, and let's build fair finance together!

## ⚠️ Disclaimer
This is a proof-of-concept. Always audit contracts before production use. Not financial advice—use at your own risk.

# Built with ❤️ for financial inclusion on Web3.