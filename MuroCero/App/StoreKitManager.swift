import Foundation
import StoreKit

struct PurchaseOutcome {
    let ok: Bool
    let error: String?
    let cancelled: Bool

    static func failure(_ message: String) -> PurchaseOutcome {
        PurchaseOutcome(ok: false, error: message, cancelled: false)
    }
}

/// Optional MuroCero Plus purchase. Free is the complete blocker; Plus only adds
/// extra rules, the advanced bypass and priority updates.
///
/// Create a non-consumable product with the identifier
/// `com.murocero.app.plus` in App Store Connect. Until it exists, `product` is
/// nil and the UI explains that Plus is not available yet.
@MainActor
final class StoreKitManager: ObservableObject {
    @Published private(set) var isPlus: Bool
    @Published private(set) var product: Product?
    @Published private(set) var isBusy = false

    private var updatesTask: Task<Void, Never>?
    private var hasLoadedProduct = false

    init() {
        let defaults = MuroCeroShared.defaults()
        isPlus = defaults.bool(forKey: MuroCeroShared.plusKey) || MuroCeroShared.hasSecretPlusUnlock(in: defaults)
        listenForTransactions()
    }

    /// Called when the user redeems a creator code in the Plus sheet.
    func unlockSecretPlus() {
        setPlus(true)
    }

    deinit {
        updatesTask?.cancel()
    }

    /// Called once when the app's UI appears.
    func prepare() async {
        await loadProductIfNeeded()
        await refreshEntitlements()
    }

    func loadProductIfNeeded() async {
        guard !hasLoadedProduct else { return }
        hasLoadedProduct = true
        do {
            product = try await Product.products(for: [MuroCeroShared.plusProductID]).first
        } catch {
            product = nil
        }
    }

    func purchase() async -> PurchaseOutcome {
        await loadProductIfNeeded()
        guard let product else {
            return .failure("product-unavailable")
        }

        isBusy = true
        defer { isBusy = false }

        do {
            let result = try await product.purchase()
            switch result {
            case .success(let verification):
                switch verification {
                case .verified(let transaction):
                    if transaction.productID == MuroCeroShared.plusProductID {
                        setPlus(true)
                    }
                    await transaction.finish()
                    return isPlus
                        ? PurchaseOutcome(ok: true, error: nil, cancelled: false)
                        : .failure("verification-failed")
                case .unverified:
                    return .failure("verification-failed")
                }
            case .userCancelled:
                return PurchaseOutcome(ok: false, error: nil, cancelled: true)
            case .pending:
                return PurchaseOutcome(ok: false, error: "purchase-pending", cancelled: false)
            @unknown default:
                return .failure("purchase-failed")
            }
        } catch {
            return .failure(error.localizedDescription)
        }
    }

    func restorePurchases() async -> PurchaseOutcome {
        isBusy = true
        defer { isBusy = false }

        do {
            try await AppStore.sync()
        } catch {
            return .failure(error.localizedDescription)
        }

        await refreshEntitlements()
        if isPlus {
            return PurchaseOutcome(ok: true, error: nil, cancelled: false)
        }
        return .failure("no-purchases")
    }

    func refreshEntitlements() async {
        var entitled = false
        for await result in Transaction.currentEntitlements {
            if case .verified(let transaction) = result,
               transaction.productID == MuroCeroShared.plusProductID,
               transaction.revocationDate == nil {
                entitled = true
            }
        }
        setPlus(entitled)
    }

    private func listenForTransactions() {
        updatesTask = Task { [weak self] in
            for await update in Transaction.updates {
                guard let self else { break }
                if case .verified(let transaction) = update {
                    if transaction.productID == MuroCeroShared.plusProductID,
                       transaction.revocationDate == nil {
                        self.setPlus(true)
                    }
                    await transaction.finish()
                }
            }
        }
    }

    private func setPlus(_ value: Bool) {
        let defaults = MuroCeroShared.defaults()
        let active = value || MuroCeroShared.hasSecretPlusUnlock(in: defaults)
        isPlus = active
        defaults.set(active, forKey: MuroCeroShared.plusKey)
    }
}
