import CryptoKit
import ExpoModulesCore
import Foundation
import Security

/// Sprint 158: non-exportable P-256 device keys in the Secure Enclave (CryptoKit, iOS 16+).
/// A signing key and a separate key-agreement key. The Keychain stores only the enclave's opaque key
/// blob (usable by this device's enclave alone), this-device-only. JS receives compressed public keys,
/// raw 64-byte signatures and ECDH x-coordinates, all base64.
public class KarmyqDeviceKeysModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KarmyqDeviceKeys")

    Function("isSupported") { () -> Bool in
      if #available(iOS 16.0, *) { return SecureEnclave.isAvailable }
      return false
    }

    AsyncFunction("generate") { (alias: String, purpose: String) throws -> String in
      guard #available(iOS 16.0, *), SecureEnclave.isAvailable else { throw KeyError.unsupported }
      guard alias.hasPrefix("karmyq.emergency.") else { throw KeyError.badAlias }
      let blob: Data
      let publicKey: Data
      switch purpose {
      case "sign":
        let key = try SecureEnclave.P256.Signing.PrivateKey()
        blob = key.dataRepresentation
        publicKey = key.publicKey.compressedRepresentation
      case "agree":
        let key = try SecureEnclave.P256.KeyAgreement.PrivateKey()
        blob = key.dataRepresentation
        publicKey = key.publicKey.compressedRepresentation
      default:
        throw KeyError.badPurpose
      }
      try Keychain.store(alias: alias, purpose: purpose, blob: blob)
      return publicKey.base64EncodedString()
    }

    AsyncFunction("publicKey") { (alias: String) throws -> String? in
      guard #available(iOS 16.0, *), let (purpose, blob) = try Keychain.load(alias: alias) else { return nil }
      if purpose == "sign" {
        return try SecureEnclave.P256.Signing.PrivateKey(dataRepresentation: blob).publicKey.compressedRepresentation.base64EncodedString()
      }
      return try SecureEnclave.P256.KeyAgreement.PrivateKey(dataRepresentation: blob).publicKey.compressedRepresentation.base64EncodedString()
    }

    AsyncFunction("sign") { (alias: String, messageB64: String) throws -> String in
      guard #available(iOS 16.0, *), let (purpose, blob) = try Keychain.load(alias: alias), purpose == "sign" else { throw KeyError.noKey }
      guard let message = Data(base64Encoded: messageB64) else { throw KeyError.badInput }
      let key = try SecureEnclave.P256.Signing.PrivateKey(dataRepresentation: blob)
      return try key.signature(for: message).rawRepresentation.base64EncodedString()
    }

    AsyncFunction("agree") { (alias: String, peerB64: String) throws -> String in
      guard #available(iOS 16.0, *), let (purpose, blob) = try Keychain.load(alias: alias), purpose == "agree" else { throw KeyError.noKey }
      guard let peerBytes = Data(base64Encoded: peerB64) else { throw KeyError.badInput }
      let key = try SecureEnclave.P256.KeyAgreement.PrivateKey(dataRepresentation: blob)
      let peer = try P256.KeyAgreement.PublicKey(compressedRepresentation: peerBytes)
      let shared = try key.sharedSecretFromKeyAgreement(with: peer)
      return shared.withUnsafeBytes { Data($0) }.base64EncodedString()
    }

    AsyncFunction("delete") { (alias: String) throws in
      try Keychain.delete(alias: alias)
    }
  }
}

enum KeyError: Error { case unsupported, badAlias, badPurpose, noKey, badInput, keychain(OSStatus) }

enum Keychain {
  private static let service = "org.karmyq.emergency.device-keys"

  static func store(alias: String, purpose: String, blob: Data) throws {
    try delete(alias: alias)
    var payload = Data(purpose.utf8)
    payload.append(0)
    payload.append(blob)
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: alias,
      kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
      kSecValueData as String: payload,
    ]
    let status = SecItemAdd(query as CFDictionary, nil)
    guard status == errSecSuccess else { throw KeyError.keychain(status) }
  }

  static func load(alias: String) throws -> (String, Data)? {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: alias,
      kSecReturnData as String: true,
      kSecMatchLimit as String: kSecMatchLimitOne,
    ]
    var out: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &out)
    if status == errSecItemNotFound { return nil }
    guard status == errSecSuccess, let data = out as? Data, let split = data.firstIndex(of: 0) else { throw KeyError.keychain(status) }
    return (String(decoding: data[..<split], as: UTF8.self), Data(data[data.index(after: split)...]))
  }

  static func delete(alias: String) throws {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: alias,
    ]
    let status = SecItemDelete(query as CFDictionary)
    guard status == errSecSuccess || status == errSecItemNotFound else { throw KeyError.keychain(status) }
  }
}
