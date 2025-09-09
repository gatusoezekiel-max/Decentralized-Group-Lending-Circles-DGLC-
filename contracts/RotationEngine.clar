(define-constant ERR-NOT-AUTHORIZED u200)
(define-constant ERR-INVALID-GROUP-ID u201)
(define-constant ERR-CYCLE-NOT-READY u202)
(define-constant ERR-INSUFFICIENT-CONTRIBUTIONS u203)
(define-constant ERR-INVALID-MEMBER u204)
(define-constant ERR-ROTATION-ALREADY-PROCESSED u205)
(define-constant ERR-INVALID-TIMESTAMP u206)
(define-constant ERR-MAX-CYCLES-EXCEEDED u207)
(define-constant ERR-INVALID-GROUP-SIZE u208)
(define-constant ERR-CONTRIBUTION-MISMATCH u209)
(define-constant ERR-PENALTY-APPLICATION-FAILED u210)
(define-constant ERR-ESCROW-RELEASE-FAILED u211)
(define-constant ERR-VOTE-NOT-VALID u212)
(define-constant ERR-DISPUTE-IN-PROGRESS u213)
(define-constant ERR-INVALID-PENALTY-RATE u214)
(define-constant ERR-CYCLE-DURATION-MISMATCH u215)
(define-data-var current-cycle uint u0)
(define-data-var group-id uint u0)
(define-data-var group-size uint u0)
(define-data-var contrib-amount uint u0)
(define-data-var cycle-duration uint u0)
(define-data-var penalty-rate uint u0)
(define-data-var voting-threshold uint u0)
(define-data-var max-cycles uint u100)
(define-data-var escrow-contract (optional principal) none)
(define-data-var contribution-vault-contract (optional principal) none)
(define-data-var repayment-handler-contract (optional principal) none)
(define-map rotation-schedule
  uint
  {
    recipient: principal,
    cycle-number: uint,
    expected-timestamp: uint,
    status: bool
  }
)
(define-map member-contributions
  { group-id: uint, member: principal }
  {
    contributed: uint,
    cycles-completed: uint,
    penalties-applied: uint,
    last-contribution: uint
  }
)
(define-map cycle-status
  uint
  {
    completed: bool,
    total-contributed: uint,
    distributed: bool,
    dispute-active: bool,
    votes-for-advance: uint
  }
)
(define-map disputes
  { cycle: uint, group-id: uint }
  {
    description: (string-utf8 200),
    votes-yes: uint,
    votes-no: uint,
    threshold-met: bool,
    resolver: principal
  }
)
(define-read-only (get-current-cycle)
  (var-get current-cycle)
)
(define-read-only (get-rotation-schedule (cycle uint))
  (map-get? rotation-schedule cycle)
)
(define-read-only (get-member-contributions (member principal))
  (map-get? member-contributions { group-id: (var-get group-id), member: member })
)
(define-read-only (get-cycle-status (cycle uint))
  (map-get? cycle-status cycle)
)
(define-read-only (get-disputes (cycle uint))
  (map-get? disputes { cycle: cycle, group-id: (var-get group-id) })
)
(define-private (validate-group-id (id uint))
  (if (is-eq id (var-get group-id))
      (ok true)
      (err ERR-INVALID-GROUP-ID))
)
(define-private (validate-cycle-ready (cycle uint))
  (let (
        (status (unwrap! (map-get? cycle-status cycle) (err ERR-CYCLE-NOT-READY)))
        (current-time block-height)
        (expected (unwrap! (get expected-timestamp (unwrap! (map-get? rotation-schedule cycle) (err ERR-CYCLE-NOT-READY))) u0))
      )
    (if (and (not (get completed status)) (>= current-time expected))
        (ok true)
        (err ERR-CYCLE-NOT-READY))
  )
)
(define-private (validate-member-eligible (member principal) (cycle uint))
  (let (
        (contrib (unwrap! (map-get? member-contributions { group-id: (var-get group-id), member: member }) (err ERR-INVALID-MEMBER)))
        (required (* (var-get contrib-amount) (+ cycle u1)))
      )
    (if (>= (get contributed contrib) required)
        (ok true)
        (err ERR-INSUFFICIENT-CONTRIBUTIONS))
  )
)
(define-private (apply-penalty (member principal) (cycle uint) (rate uint))
  (if (<= rate u100)
      (let (
            (contrib (unwrap! (map-get? member-contributions { group-id: (var-get group-id), member: member }) (err ERR-INVALID-MEMBER)))
            (penalty-amount (/ (* (get contributed contrib) rate) u100))
          )
        (map-set member-contributions { group-id: (var-get group-id), member: member }
          {
            contributed: (- (get contributed contrib) penalty-amount),
            cycles-completed: (get cycles-completed contrib),
            penalties-applied: (+ (get penalties-applied contrib) u1),
            last-contribution: block-height
          }
        )
        (ok penalty-amount)
      )
      (err ERR-INVALID-PENALTY-RATE))
)
(define-private (release-escrow (cycle uint) (recipient principal) (amount uint))
  (let (
        (escrow (var-get escrow-contract))
      )
    (if (is-some escrow)
        (let (
              (escrow-principal (unwrap-panic escrow))
            )
          (try! (contract-call? escrow-principal release-funds recipient amount cycle))
          (ok true)
        )
        (err ERR-ESCROW-RELEASE-FAILED))
  )
)
(define-private (record-vote (cycle uint) (vote bool))
  (let (
        (dispute (unwrap! (map-get? disputes { cycle: cycle, group-id: (var-get group-id) }) (err ERR-DISPUTE-IN-PROGRESS)))
        (new-votes-yes (if vote (+ (get votes-yes dispute) u1) (get votes-yes dispute)))
        (new-votes-no (if (not vote) (+ (get votes-no dispute) u1) (get votes-no dispute)))
        (total-votes (+ new-votes-yes new-votes-no))
        (threshold (/ (* (var-get voting-threshold) (var-get group-size)) u100))
        (met (or (> new-votes-yes threshold) (> new-votes-no threshold)))
      )
    (map-set disputes { cycle: cycle, group-id: (var-get group-id) }
      {
        description: (get description dispute),
        votes-yes: new-votes-yes,
        votes-no: new-votes-no,
        threshold-met: met,
        resolver: tx-sender
      }
    )
    (ok met)
  )
)
(define-public (initialize-rotation-engine
  (gid uint)
  (size uint)
  (amount uint)
  (duration uint)
  (penalty uint)
  (threshold uint)
  (escrow principal)
  (vault principal)
  (repayment principal)
  (members (list 50 principal))
)
  (begin
    (asserts! (is-eq (var-get current-cycle) u0) (err ERR-ROTATION-ALREADY-PROCESSED))
    (asserts! (< (len members) size) (err ERR-INVALID-GROUP-SIZE))
    (asserts! (> size u0) (err ERR-INVALID-GROUP-SIZE))
    (asserts! (> amount u0) (err ERR-INVALID-CONTRIB-AMOUNT))
    (asserts! (> duration u0) (err ERR-INVALID-CYCLE-DUR))
    (asserts! (<= penalty u100) (err ERR-INVALID-PENALTY-RATE))
    (asserts! (and (> threshold u0) (<= threshold u100)) (err ERR-INVALID-VOTING-THRESHOLD))
    (var-set group-id gid)
    (var-set group-size size)
    (var-set contrib-amount amount)
    (var-set cycle-duration duration)
    (var-set penalty-rate penalty)
    (var-set voting-threshold threshold)
    (var-set escrow-contract (some escrow))
    (var-set contribution-vault-contract (some vault))
    (var-set repayment-handler-contract (some repayment))
    (var-set current-cycle u1)
    (let (
          (initial-cycle u0)
          (initial-ts block-height)
        )
      (map-set cycle-status initial-cycle { completed: false, total-contributed: u0, distributed: false, dispute-active: false, votes-for-advance: u0 })
    )
    (fold
      (lambda (index member)
        (let (
              (cycle-index index)
              (expected-ts (+ initial-ts (* duration (+ index u1))))
            )
          (map-set rotation-schedule cycle-index
            {
              recipient: member,
              cycle-number: cycle-index,
              expected-timestamp: expected-ts,
              status: false
            }
          )
          (map-set member-contributions { group-id: gid, member: member }
            {
              contributed: u0,
              cycles-completed: u0,
              penalties-applied: u0,
              last-contribution: u0
            }
          )
          (+ index u1)
        )
      )
      u0
      members
    )
    (print { event: "rotation-engine-initialized", group-id: gid })
    (ok true)
  )
)
(define-public (advance-cycle (cycle uint))
  (let (
        (current (var-get current-cycle))
        (gid (var-get group-id))
      )
    (try! (validate-group-id gid))
    (asserts! (is-eq cycle current) (err ERR-CYCLE-NOT-READY))
    (try! (validate-cycle-ready cycle))
    (let (
          (schedule (unwrap! (map-get? rotation-schedule cycle) (err ERR-INVALID-MEMBER)))
          (recipient (get recipient schedule))
          (status (unwrap! (map-get? cycle-status cycle) (err ERR-CYCLE-NOT-READY)))
          (total-contrib (get total-contributed status))
          (vault (var-get contribution-vault-contract))
        )
      (asserts! (> total-contrib u0) (err ERR-INSUFFICIENT-CONTRIBUTIONS))
      (if (is-some vault)
          (let (
                (vault-principal (unwrap-panic vault))
              )
            (try! (contract-call? vault-principal transfer-pool recipient total-contrib))
          )
          (ok true)
      )
      (try! (release-escrow cycle recipient total-contrib))
      (map-set rotation-schedule cycle { recipient: recipient, cycle-number: cycle, expected-timestamp: (get expected-timestamp schedule), status: true })
      (map-set cycle-status cycle { completed: true, total-contributed: total-contrib, distributed: true, dispute-active: false, votes-for-advance: u0 })
      (var-set current-cycle (+ current u1))
      (if (>= (var-get current-cycle) (var-get max-cycles))
          (var-set current-cycle u0)
      )
      (print { event: "cycle-advanced", cycle: cycle, recipient: recipient })
      (ok true)
    )
  )
)
(define-public (contribute-to-cycle (cycle uint) (amount uint))
  (let (
        (gid (var-get group-id))
        (member tx-sender)
      )
    (try! (validate-group-id gid))
    (asserts! (is-eq cycle (var-get current-cycle)) (err ERR-CYCLE-NOT-READY))
    (asserts! (is-eq amount (var-get contrib-amount)) (err ERR-CONTRIBUTION-MISMATCH))
    (let (
          (existing (map-get? member-contributions { group-id: gid, member: member }))
          (new-contrib (+ (get-panic? contributed existing) amount))
        )
      (map-set member-contributions { group-id: gid, member: member }
        {
          contributed: new-contrib,
          cycles-completed: (get cycles-completed existing),
          penalties-applied: (get penalties-applied existing),
          last-contribution: block-height
        }
      )
      (let (
            (cycle-stat (unwrap! (map-get? cycle-status cycle) (err ERR-CYCLE-NOT-READY)))
            (new-total (+ (get total-contributed cycle-stat) amount))
          )
        (map-set cycle-status cycle { completed: (get completed cycle-stat), total-contributed: new-total, distributed: (get distributed cycle-stat), dispute-active: (get dispute-active cycle-stat), votes-for-advance: (get votes-for-advance cycle-stat) })
      )
      (print { event: "contribution-added", cycle: cycle, member: member, amount: amount })
      (ok true)
    )
  )
)
(define-public (initiate-dispute (cycle uint) (description (string-utf8 200)))
  (let (
        (gid (var-get group-id))
      )
    (try! (validate-group-id gid))
    (asserts! (not (get dispute-active (unwrap! (map-get? cycle-status cycle) (err ERR-DISPUTE-IN-PROGRESS)))) (err ERR-DISPUTE-IN-PROGRESS))
    (map-set disputes { cycle: cycle, group-id: gid }
      {
        description: description,
        votes-yes: u0,
        votes-no: u0,
        threshold-met: false,
        resolver: tx-sender
      }
    )
    (map-set cycle-status cycle { completed: false, total-contributed: (get total-contributed (unwrap! (map-get? cycle-status cycle) (err ERR-CYCLE-NOT-READY))), distributed: false, dispute-active: true, votes-for-advance: u0 })
    (print { event: "dispute-initiated", cycle: cycle, description: description })
    (ok true)
  )
)
(define-public (vote-on-dispute (cycle uint) (vote bool))
  (let (
        (gid (var-get group-id))
        (dispute (unwrap! (map-get? disputes { cycle: cycle, group-id: gid }) (err ERR-DISPUTE-IN-PROGRESS)))
      )
    (try! (validate-group-id gid))
    (try! (record-vote cycle vote))
    (if (get threshold-met dispute)
        (begin
          (map-set cycle-status cycle { completed: true, total-contributed: (get total-contributed (unwrap! (map-get? cycle-status cycle) (err ERR-CYCLE-NOT-READY))), distributed: true, dispute-active: false, votes-for-advance: (get votes-for-advance (unwrap! (map-get? cycle-status cycle) (err ERR-CYCLE-NOT-READY))) })
          (print { event: "dispute-resolved", cycle: cycle, outcome: vote })
          (ok true)
        )
        (ok false)
    )
  )
)
(define-public (apply-default-penalty (member principal) (cycle uint))
  (begin
    (try! (validate-member-eligible member cycle))
    (try! (apply-penalty member cycle (var-get penalty-rate)))
    (print { event: "penalty-applied", member: member, cycle: cycle })
    (ok true)
  )
)
(define-public (get-next-recipient)
  (ok (get recipient (unwrap! (map-get? rotation-schedule (var-get current-cycle)) { recipient: tx-sender, cycle-number: u0, expected-timestamp: u0, status: false })))
)
(define-public (reset-cycle (cycle uint))
  (begin
    (asserts! (is-eq tx-sender (unwrap! (var-get escrow-contract) tx-sender)) (err ERR-NOT-AUTHORIZED))
    (map-set cycle-status cycle { completed: false, total-contributed: u0, distributed: false, dispute-active: false, votes-for-advance: u0 })
    (print { event: "cycle-reset", cycle: cycle })
    (ok true)
  )
)
(define-public (set-max-cycles (new-max uint))
  (begin
    (asserts! (is-eq tx-sender (unwrap! (var-get escrow-contract) tx-sender)) (err ERR-NOT-AUTHORIZED))
    (asserts! (> new-max u0) (err ERR-MAX-CYCLES-EXCEEDED))
    (var-set max-cycles new-max)
    (ok true)
  )
)