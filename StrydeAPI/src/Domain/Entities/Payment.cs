using Stryde.Domain.Common;
using Stryde.Domain.Enums;

namespace Stryde.Domain.Entities;

/// <summary>
/// Records a single Monobank invoice tied to a premium subscription purchase.
/// Created when the user initiates checkout; updated when the Monobank webhook arrives.
/// </summary>
public class Payment : BaseAuditableEntity
{
    /// <summary>Unique order identifier sent to Monobank as <c>reference</c> and echoed back in the webhook.</summary>
    public required string OrderId { get; set; }

    /// <summary>ASP.NET Core Identity user ID of the buyer.</summary>
    public required string UserId { get; set; }

    /// <summary>Charged amount (UAH).</summary>
    public decimal Amount { get; set; }

    /// <summary>ISO-4217 currency code — currently always "UAH".</summary>
    public string Currency { get; set; } = "UAH";

    /// <summary>Human-readable description shown on the Monobank checkout page.</summary>
    public required string Description { get; set; }

    /// <summary>Number of premium months this purchase grants.</summary>
    public int PlanMonths { get; set; }

    /// <summary>Current payment lifecycle status.</summary>
    public PaymentStatus Status { get; set; } = PaymentStatus.Pending;

    /// <summary>Monobank invoice identifier returned by POST /api/merchant/invoice/create.</summary>
    public string? MonoInvoiceId { get; set; }

    /// <summary>Hosted Monobank checkout URL — opened by the mobile client in a browser.</summary>
    public string? MonoPageUrl { get; set; }

    /// <summary>UTC timestamp when the payment was confirmed by the Monobank webhook.</summary>
    public DateTimeOffset? CompletedAt { get; set; }
}
