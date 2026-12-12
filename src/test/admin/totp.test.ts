import assert from "assert";
import crypto from "crypto";
import {
  base32Encode,
  base32Decode,
  generateTotpSecret,
  generateTotpToken,
  verifyTotpToken,
  encryptSecret,
  decryptSecret,
  generateRecoveryCodes,
  verifyAndConsumeRecoveryCode,
} from "../../lib/admin/totp";

export async function testTotpAndSecurity() {
  console.log("  🧪 [TEST] Moteur TOTP RFC 6238, Chiffrement AES-GCM & Codes de Secours");

  // 1. Base32 Encoding / Decoding roundtrip
  const testBuffer = Buffer.from("CeilowSuperAdminSecret12345!");
  const encoded = base32Encode(testBuffer);
  const decoded = base32Decode(encoded);
  assert.strictEqual(
    decoded.toString("utf8"),
    testBuffer.toString("utf8"),
    "Base32 roundtrip doit restaurer la chaîne originale"
  );
  console.log("    ✅ Encodage / Décodage Base32 validé");

  // 2. RFC 6238 TOTP generation & verification
  const secret = generateTotpSecret();
  const nowMs = 1700000000000; // Fixed timestamp
  const currentStep = BigInt(Math.floor(nowMs / 1000 / 30));
  const validToken = generateTotpToken(secret, currentStep);

  assert.strictEqual(validToken.length, 6, "Le token TOTP doit faire 6 chiffres");

  // Verify at exact time
  const verifyCurrent = verifyTotpToken({
    secret,
    code: validToken,
    timestampMs: nowMs,
  });
  assert.strictEqual(verifyCurrent.valid, true);
  assert.strictEqual(verifyCurrent.acceptedStep, currentStep);

  // Verify at step - 1 (within window 1)
  const tokenPrev = generateTotpToken(secret, currentStep - 1n);
  const verifyPrev = verifyTotpToken({
    secret,
    code: tokenPrev,
    timestampMs: nowMs,
  });
  assert.strictEqual(verifyPrev.valid, true);

  // Verify at step + 2 (outside window 1)
  const tokenFar = generateTotpToken(secret, currentStep + 2n);
  const verifyFar = verifyTotpToken({
    secret,
    code: tokenFar,
    timestampMs: nowMs,
  });
  assert.strictEqual(verifyFar.valid, false, "Un code hors de la fenêtre doit être refusé");

  // 3. Anti-Replay Protection
  const verifyReplay = verifyTotpToken({
    secret,
    code: validToken,
    lastAcceptedStep: currentStep, // Already accepted at this step
    timestampMs: nowMs,
  });
  assert.strictEqual(
    verifyReplay.valid,
    false,
    "Un code TOTP déjà accepté au même pas de temps doit être rejeté (anti-rejeu)"
  );
  console.log("    ✅ Génération TOTP RFC 6238 et protection anti-rejeu validées");

  // 4. AES-256-GCM Encryption / Decryption
  const testKey = crypto.randomBytes(32).toString("base64");
  const rawSecret = "JBSWY3DPEHPK3PXP";
  const encrypted1 = encryptSecret(rawSecret, testKey);
  const encrypted2 = encryptSecret(rawSecret, testKey);

  assert.notStrictEqual(
    encrypted1,
    encrypted2,
    "Deux chiffrements du même secret doivent avoir des IV aléatoires distincts"
  );

  const decrypted1 = decryptSecret(encrypted1, testKey);
  assert.strictEqual(decrypted1, rawSecret, "Déchiffrement AES-256-GCM valide");

  assert.throws(() => {
    // Tamper ciphertext
    const tampered = encrypted1.slice(0, -4) + "AAAA";
    decryptSecret(tampered, testKey);
  }, "La modification du tag ou ciphertext doit lever une exception d'authentification");
  console.log("    ✅ Chiffrement AES-256-GCM authentifié et intègre validé");

  // 5. Recovery codes generation and single-use consumption
  const { plainCodes, hashedCodes } = await generateRecoveryCodes();
  assert.strictEqual(plainCodes.length, 10);
  assert.strictEqual(hashedCodes.length, 10);

  const firstCode = plainCodes[0];
  const consumeResult = await verifyAndConsumeRecoveryCode(firstCode, hashedCodes);
  assert.strictEqual(consumeResult.valid, true);
  assert.strictEqual(
    consumeResult.remainingHashes.length,
    9,
    "Le code de secours consommé doit être retiré de la liste"
  );

  // Attempting to reuse the consumed code
  const reuseResult = await verifyAndConsumeRecoveryCode(
    firstCode,
    consumeResult.remainingHashes
  );
  assert.strictEqual(
    reuseResult.valid,
    false,
    "Un code de secours déjà consommé doit être formellement rejeté"
  );
  console.log("    ✅ Codes de secours (génération de 10, usage unique, retrait automatique) validés");
}
