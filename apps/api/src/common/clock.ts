/** Injectable time source so urgency and retention logic are testable with a frozen date. */
export abstract class Clock {
  abstract now(): Date;
}

export class SystemClock extends Clock {
  now(): Date {
    return new Date();
  }
}

export class FixedClock extends Clock {
  constructor(private readonly date: Date) {
    super();
  }
  now(): Date {
    return new Date(this.date);
  }
}
