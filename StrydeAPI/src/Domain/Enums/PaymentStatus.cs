namespace Stryde.Domain.Enums;

/// <summary>Monobank invoice lifecycle status.</summary>
public enum PaymentStatus
{
    /// <summary>Order created; awaiting user action on Monobank checkout.</summary>
    Pending = 0,

    /// <summary>Payment confirmed by the Monobank webhook (status = "success").</summary>
    Completed = 1,

    /// <summary>Payment failed, declined, expired, or reversed.</summary>
    Failed = 2,

    /// <summary>Payment was refunded after completion.</summary>
    Refunded = 3,

    /// <summary>Monobank reported the invoice is being processed or held (status = "processing"/"hold").</summary>
    Processing = 4,
}
