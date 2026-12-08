import type { Plate } from "@/lib/types"
import type { PlateRead } from "@/lib/plate/recognizer"

/**
 * رأی‌گیری بین فریم‌های متوالی: هر فریم ممکن است یکی دو کاراکتر را اشتباه بخواند
 * (لرزش، تاری، انعکاس نور). نتیجه فقط وقتی پذیرفته می‌شود که برای هر جایگاه،
 * یک مقدار در چند فریم اخیر اکثریت قاطع داشته باشد.
 */
export class PlateConsensus {
  private reads: PlateRead[] = []

  constructor(
    private window = 10,
    private minVotes = 3,
    private minShare = 0.6,
  ) {}

  reset() {
    this.reads = []
  }

  get count() {
    return this.reads.length
  }

  push(read: PlateRead | null) {
    if (!read || !read.complete) return
    this.reads.push(read)
    if (this.reads.length > this.window) this.reads.shift()
  }

  /** بهترین تخمین فعلی برای هر جایگاه + میزان توافق */
  current(): { plate: Plate; agreement: number[]; stable: boolean; letterStable: boolean; regionStable: boolean } | null {
    if (!this.reads.length) return null
    const winners: string[] = []
    const agreement: number[] = []
    for (let pos = 0; pos < 8; pos++) {
      const votes = new Map<string, number>()
      let total = 0
      for (const r of this.reads) {
        const c = r.chars[pos]
        if (!c?.value) continue
        // رأی وزن‌دار با اطمینان کاراکتر
        const wgt = 0.5 + Math.min(1, Math.max(0, c.score))
        votes.set(c.value, (votes.get(c.value) ?? 0) + wgt)
        total += wgt
      }
      const best = [...votes.entries()].sort((a, b) => b[1] - a[1])[0]
      winners.push(best ? best[0] : "")
      const supporters = best ? this.reads.filter((r) => r.chars[pos]?.value === best[0]).length : 0
      const need = this.reads.every((r) => "plateBox" in r) ? Math.min(2, this.minVotes) : this.minVotes
      agreement.push(best && total ? Math.min(best[1] / total, supporters / need) : 0)
    }
    // مدل آموزش‌دیده خیلی دقیق‌تر از روش الگوست؛ دو فریمِ هم‌نظر کافی است
    const minVotes = this.reads.length && this.reads.every((r) => "plateBox" in r) ? Math.min(2, this.minVotes) : this.minVotes
    const ok = (pos: number) => {
      const supporters = this.reads.filter((r) => r.chars[pos]?.value === winners[pos]).length
      return !!winners[pos] && supporters >= minVotes && agreement[pos] >= this.minShare
    }
    const mainStable = [0, 1, 3, 4, 5].every(ok)
    return {
      plate: {
        twoDigits: winners[0] + winners[1],
        letter: winners[2],
        threeDigits: winners[3] + winners[4] + winners[5],
        region: winners[6] + winners[7],
      },
      agreement,
      stable: mainStable,
      letterStable: ok(2),
      regionStable: ok(6) && ok(7),
    }
  }
}
