namespace Stryde.Domain.Enums;

public enum ScaleTrigger
{
    HighTSB = 0,          // TSB > +20 → athlete is over-rested → increase load
    LowTSB = 1,           // TSB < -30 → athlete is over-trained → decrease load
    ConsistentOverRpe = 2, // Actual RPE > target for 3+ sessions → too hard
    UnderPerformance = 3   // Actual RPE < target - 2 → too easy
}
