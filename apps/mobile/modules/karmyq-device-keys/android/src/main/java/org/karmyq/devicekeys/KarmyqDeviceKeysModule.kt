package org.karmyq.devicekeys

import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.security.keystore.StrongBoxUnavailableException
import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.math.BigInteger
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.Signature
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec
import java.security.spec.ECPoint
import java.security.spec.ECPublicKeySpec
import javax.crypto.KeyAgreement

/**
 * Sprint 158: non-exportable P-256 device keys in the Android Keystore (StrongBox when present).
 * A signing key (ECDSA SHA-256) and a separate key-agreement key (ECDH, Android 12 / API 31+).
 * Private keys never leave the Keystore; JS receives compressed public keys, raw 64-byte signatures
 * and ECDH x-coordinates, all base64.
 */
class KarmyqDeviceKeysModule : Module() {
  private val keyStore: KeyStore by lazy { KeyStore.getInstance("AndroidKeyStore").apply { load(null) } }

  override fun definition() = ModuleDefinition {
    Name("KarmyqDeviceKeys")

    Function("isSupported") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.S }

    AsyncFunction("generate") { alias: String, purpose: String ->
      require(Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) { "Android 12 or later is required" }
      require(alias.startsWith("karmyq.emergency.")) { "unexpected key alias" }
      if (keyStore.containsAlias(alias)) keyStore.deleteEntry(alias)
      val purposes = when (purpose) {
        "sign" -> KeyProperties.PURPOSE_SIGN
        "agree" -> KeyProperties.PURPOSE_AGREE_KEY
        else -> throw IllegalArgumentException("purpose must be sign or agree")
      }
      fun spec(strongBox: Boolean) = KeyGenParameterSpec.Builder(alias, purposes)
        .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
        .setDigests(KeyProperties.DIGEST_SHA256)
        .setIsStrongBoxBacked(strongBox)
        .build()
      val generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore")
      try {
        generator.initialize(spec(true))
        generator.generateKeyPair()
      } catch (e: StrongBoxUnavailableException) {
        generator.initialize(spec(false))
        generator.generateKeyPair()
      }
      encode(compressedPublic(alias))
    }

    AsyncFunction("publicKey") { alias: String ->
      if (!keyStore.containsAlias(alias)) null else encode(compressedPublic(alias))
    }

    AsyncFunction("sign") { alias: String, messageB64: String ->
      val signer = Signature.getInstance("SHA256withECDSA")
      signer.initSign(privateKey(alias))
      signer.update(decode(messageB64))
      encode(derToRaw(signer.sign()))
    }

    AsyncFunction("agree") { alias: String, peerCompressedB64: String ->
      val agreement = KeyAgreement.getInstance("ECDH", "AndroidKeyStore")
      agreement.init(privateKey(alias))
      agreement.doPhase(publicFromCompressed(decode(peerCompressedB64), alias), true)
      encode(agreement.generateSecret())
    }

    AsyncFunction("delete") { alias: String ->
      if (keyStore.containsAlias(alias)) keyStore.deleteEntry(alias)
    }
  }

  private fun privateKey(alias: String): PrivateKey =
    keyStore.getKey(alias, null) as? PrivateKey ?: throw IllegalStateException("no device key")

  private fun publicKeyOf(alias: String): ECPublicKey =
    keyStore.getCertificate(alias)?.publicKey as? ECPublicKey ?: throw IllegalStateException("no device key")

  private fun compressedPublic(alias: String): ByteArray {
    val w = publicKeyOf(alias).w
    val out = ByteArray(33)
    out[0] = if (w.affineY.testBit(0)) 0x03 else 0x02
    val x = unsigned32(w.affineX)
    System.arraycopy(x, 0, out, 1, 32)
    return out
  }

  /** Decompress a P-256 point (p ≡ 3 mod 4, so y = rhs^((p+1)/4)) and build a public key on our curve. */
  private fun publicFromCompressed(bytes: ByteArray, alias: String): java.security.PublicKey {
    require(bytes.size == 33 && (bytes[0].toInt() == 2 || bytes[0].toInt() == 3)) { "not a compressed P-256 key" }
    val params = publicKeyOf(alias).params
    val p = (params.curve.field as java.security.spec.ECFieldFp).p
    val x = BigInteger(1, bytes.copyOfRange(1, 33))
    val rhs = x.pow(3).add(params.curve.a.multiply(x)).add(params.curve.b).mod(p)
    var y = rhs.modPow(p.add(BigInteger.ONE).shiftRight(2), p)
    require(y.multiply(y).mod(p) == rhs) { "point is not on the curve" }
    if (y.testBit(0) != (bytes[0].toInt() == 3)) y = p.subtract(y)
    return KeyFactory.getInstance("EC").generatePublic(ECPublicKeySpec(ECPoint(x, y), params))
  }

  private fun unsigned32(n: BigInteger): ByteArray {
    val raw = n.toByteArray()
    val out = ByteArray(32)
    val start = maxOf(0, raw.size - 32)
    System.arraycopy(raw, start, out, 32 - (raw.size - start), raw.size - start)
    return out
  }

  /** ASN.1 DER ECDSA signature to raw r||s (32 bytes each). */
  private fun derToRaw(der: ByteArray): ByteArray {
    var i = 2
    if (der[1].toInt() and 0x80 != 0) i += der[1].toInt() and 0x7f
    require(der[i].toInt() == 0x02) { "bad signature" }
    val rLen = der[i + 1].toInt()
    val r = BigInteger(1, der.copyOfRange(i + 2, i + 2 + rLen))
    i += 2 + rLen
    require(der[i].toInt() == 0x02) { "bad signature" }
    val sLen = der[i + 1].toInt()
    val s = BigInteger(1, der.copyOfRange(i + 2, i + 2 + sLen))
    return unsigned32(r) + unsigned32(s)
  }

  private fun encode(bytes: ByteArray) = Base64.encodeToString(bytes, Base64.NO_WRAP)
  private fun decode(text: String) = Base64.decode(text, Base64.NO_WRAP)
}
