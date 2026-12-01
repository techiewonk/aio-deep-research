# Neutral toy resource-sharing replay

Use this offline replay to inspect how one fictional counting marker is distributed per round. A token here is only that marker; the trace is not an access, identity, or permission record.

Find the local helper under **Bounded experiment decision ledger** in the [fixture index](verified-fragment-fixtures.md).

## Check the neutral toy trace

Call `replayNeutralSharing({ seed: 1, participants: ['oak', 'ash', 'elm'], rounds: 120 }, { shares: [1/3, 1/3, 1/3], maxDistance: 0.08 })`. Each round refills a one-token pool, shuffles activation order, and awards the token to the first participant. Participants have no group or location attributes. The result records every activation order and recipient, then compares recipient shares to the frozen uniform reference in participant-list order. The distance is half the sum of absolute share differences. A passing tolerance checks only this fixture, not the validity of the model outside it.

Check that each round contains every participant exactly once, that its recipient is first in that order, and that the counts across all participants sum to 120. Count recipients from the trace, divide by 120 in participant-list order, and compare those observed shares to the separately declared reference. A match does not establish fairness or validity outside the toy.
