import { Data, Effect } from "effect"

export interface Ballot {
  readonly participant: string
  readonly option: string
}

export interface Room {
  readonly active: boolean
  readonly options: ReadonlyArray<string>
  readonly removed: ReadonlySet<string>
  /** Writes one row. Throws when the database is down. */
  readonly save: (ballot: Ballot) => void
}

/** The voter was removed from the session. */
export class ParticipantRemoved extends Data.TaggedError("ParticipantRemoved")<{ readonly participant: string }> {}

/** The poll is not open. */
export class PollNotActive extends Data.TaggedError("PollNotActive") {}

/** The answer is not one of the poll's options. */
export class InvalidResponse extends Data.TaggedError("InvalidResponse")<{ readonly option: string }> {}

export const say = {
  counted: "Your vote was counted.",
  removed: "You are no longer in this workshop.",
  closed: "This poll has closed, so your vote wasn't counted.",
  invalid: "That is not an option on this poll. Pick another."
}

/** Stores one vote. A throwing `room.save` is a defect, not a failure in `E`. */
export const cast = (
  room: Room,
  ballot: Ballot
): Effect.Effect<void, ParticipantRemoved | PollNotActive | InvalidResponse> =>
  Effect.gen(function* () {
    if (room.removed.has(ballot.participant)) {
      return yield* new ParticipantRemoved({ participant: ballot.participant })
    }
    if (!room.active) return yield* new PollNotActive()
    if (!room.options.includes(ballot.option)) return yield* new InvalidResponse({ option: ballot.option })
    yield* Effect.sync(() => room.save(ballot))
  })

/** The sentence on the voter's phone. */
export const reply = (room: Room, ballot: Ballot): Effect.Effect<string> =>
  cast(room, ballot).pipe(
    Effect.as(say.counted),
    Effect.catchTags({
      ParticipantRemoved: () => Effect.succeed(say.removed),
      PollNotActive: () => Effect.succeed(say.closed),
      InvalidResponse: () => Effect.succeed(say.invalid)
    })
  )
