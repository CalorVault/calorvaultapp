import * as AppleAuthentication from 'expo-apple-authentication';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  CommunityError,
  resetPasswordWithCode,
  sendPasswordResetCode,
  signIn,
  signInWithApple,
  signUp,
} from '../lib/community';
import { track } from '../lib/analytics';
import { colors, spacing } from '../theme';
import { friendlyError } from '../lib/errors';
import { MailIcon } from './NavIcons';

// Sign in / sign up for a CalorVault account, used in Community. It starts with
// two buttons, Continue with Apple and Continue with Email; the email one opens
// the email and password form, which can also reset a forgotten password with
// an emailed code. Without Sign in with Apple it goes straight to the form.
export function AuthForm({
  url,
  anonKey,
  t,
  onSignedIn,
  initialMode = 'signIn',
  header,
  footer,
}: {
  url: string;
  anonKey: string;
  t: any;
  onSignedIn: () => void;
  initialMode?: 'signIn' | 'signUp';
  // Shown above the heading and below the form, inside the same scroll view.
  header?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const [mode, setMode] = useState<'signIn' | 'signUp' | 'forgot'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  // Every iPhone this app runs on has Sign in with Apple, so start by assuming
  // it (the check below confirms it) and the two buttons show straight away.
  const [appleAvailable, setAppleAvailable] = useState(Platform.OS === 'ios');
  const [step, setStep] = useState<'choose' | 'email'>('choose');
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    AppleAuthentication.isAvailableAsync()
      .then(setAppleAvailable)
      .catch(() => setAppleAvailable(false));
  }, []);

  function showError(title: string, err: unknown) {
    Alert.alert(title, friendlyError(err, t));
  }

  async function handleSubmit() {
    setBusy(true);
    try {
      if (mode === 'signUp') {
        await signUp(url, anonKey, email, password, username);
        track('signed_up', { method: 'email' });
      } else {
        await signIn(url, anonKey, email, password);
        track('signed_in', { method: 'email' });
      }
      onSignedIn();
    } catch (err) {
      showError(t.community.authErrorTitle, err);
    } finally {
      setBusy(false);
    }
  }

  async function handleApple() {
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      });
      if (!credential.identityToken) throw new CommunityError(t.community.appleFailed);
      setBusy(true);
      await signInWithApple(url, anonKey, credential.identityToken);
      track('signed_in', { method: 'apple' });
      onSignedIn();
    } catch (err) {
      if ((err as { code?: string }).code === 'ERR_REQUEST_CANCELED') return;
      showError(t.community.authErrorTitle, err);
    } finally {
      setBusy(false);
    }
  }

  async function handleSendCode() {
    if (!email.trim()) return;
    setBusy(true);
    try {
      await sendPasswordResetCode(url, anonKey, email);
      setCodeSent(true);
    } catch (err) {
      showError(t.community.resetFailedTitle, err);
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPassword() {
    if (!code.trim() || !password) return;
    setBusy(true);
    try {
      await resetPasswordWithCode(url, anonKey, email, code, password);
      onSignedIn();
    } catch (err) {
      showError(t.community.resetFailedTitle, err);
    } finally {
      setBusy(false);
    }
  }

  function switchMode(next: 'signIn' | 'signUp' | 'forgot') {
    setMode(next);
    setPassword('');
    setCode('');
    setCodeSent(false);
  }

  // Back from the email form to the two buttons, as the screen first opened.
  function switchStep(next: 'choose' | 'email') {
    setStep(next);
    if (next === 'choose') switchMode(initialMode);
  }

  function submitButton(label: string, onPress: () => void) {
    return (
      <Pressable
        style={({ pressed }) => [styles.primaryButton, pressed && styles.pressedDim]}
        onPress={onPress}
        disabled={busy}
      >
        {busy ? (
          <ActivityIndicator color={colors.background} />
        ) : (
          <Text style={styles.primaryButtonText}>{label}</Text>
        )}
      </Pressable>
    );
  }

  const emailInput = (
    <TextInput
      style={styles.keyInput}
      placeholder={t.community.emailPlaceholder}
      placeholderTextColor={colors.textMuted}
      value={email}
      onChangeText={setEmail}
      autoCapitalize="none"
      autoCorrect={false}
      keyboardType="email-address"
      textContentType="emailAddress"
      editable={!codeSent}
    />
  );

  if (mode === 'forgot') {
    return (
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.authContainer} keyboardShouldPersistTaps="handled">
          {!appleAvailable && header}
          <Text style={styles.heading}>{t.community.resetTitle}</Text>
          <Text style={styles.copy}>
            {codeSent ? `${t.community.codeSentCopy} ${email.trim()}` : t.community.resetCopy}
          </Text>
          <View style={styles.card}>
            {emailInput}
            {codeSent ? (
              <>
                <TextInput
                  style={styles.keyInput}
                  placeholder={t.community.codePlaceholder}
                  placeholderTextColor={colors.textMuted}
                  value={code}
                  onChangeText={setCode}
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  autoComplete="one-time-code"
                  maxLength={10}
                />
                <TextInput
                  style={styles.keyInput}
                  placeholder={t.community.newPasswordPlaceholder}
                  placeholderTextColor={colors.textMuted}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  textContentType="newPassword"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <Text style={styles.hint}>{t.community.passwordHint}</Text>
                {submitButton(t.community.resetButton, handleResetPassword)}
              </>
            ) : (
              submitButton(t.community.sendCode, handleSendCode)
            )}
            <Pressable
              style={({ pressed }) => [styles.linkButton, pressed && styles.pressedDim]}
              onPress={() => switchMode('signIn')}
            >
              <Text style={styles.linkButtonText}>{t.community.backToSignIn}</Text>
            </Pressable>
          </View>
          {footer}
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  const heading = (
    <Text style={styles.heading}>
      {mode === 'signUp' ? t.community.signUpTitle : t.community.signInTitle}
    </Text>
  );

  // First step: one tap for Apple, or on to the email form.
  if (appleAvailable && step === 'choose') {
    return (
      <ScrollView contentContainerStyle={styles.authContainer}>
        {header}
        {heading}
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={28}
          style={styles.appleButton}
          onPress={handleApple}
        />
        <Pressable
          style={({ pressed }) => [styles.emailButton, pressed && styles.pressedDim]}
          onPress={() => setStep('email')}
          disabled={busy}
          accessibilityRole="button"
        >
          <MailIcon size={22} color={colors.text} />
          <Text
            style={styles.emailButtonText}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            maxFontSizeMultiplier={1.3}
          >
            {t.community.continueWithEmail}
          </Text>
        </Pressable>
        {busy && <ActivityIndicator color={colors.accent} />}
        <Text style={styles.terms}>{t.community.termsNotice}</Text>
        {footer}
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.authContainer} keyboardShouldPersistTaps="handled">
        {appleAvailable ? (
          <Pressable
            style={({ pressed }) => [styles.backLink, pressed && styles.pressedDim]}
            onPress={() => switchStep('choose')}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={styles.backLinkText}>‹ {t.common.back}</Text>
          </Pressable>
        ) : (
          header
        )}
        {heading}
        <View style={styles.card}>
          {emailInput}
          <TextInput
            style={styles.keyInput}
            placeholder={t.community.passwordPlaceholder}
            placeholderTextColor={colors.textMuted}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            textContentType={mode === 'signUp' ? 'newPassword' : 'password'}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {mode === 'signUp' && <Text style={styles.hint}>{t.community.passwordHint}</Text>}
          {mode === 'signIn' && (
            <Pressable
              style={({ pressed }) => [styles.forgotLink, pressed && styles.pressedDim]}
              onPress={() => switchMode('forgot')}
              hitSlop={6}
            >
              <Text style={styles.forgotLinkText}>{t.community.forgotPassword}</Text>
            </Pressable>
          )}
          {mode === 'signUp' && (
            <>
              <TextInput
                style={styles.keyInput}
                placeholder={t.community.usernamePlaceholder}
                placeholderTextColor={colors.textMuted}
                value={username}
                onChangeText={setUsername}
                maxLength={20}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Text style={styles.hint}>{t.community.usernameHint}</Text>
            </>
          )}
          {submitButton(
            mode === 'signUp' ? t.community.signUpButton : t.community.signInButton,
            handleSubmit
          )}
          <Pressable
            style={({ pressed }) => [styles.linkButton, pressed && styles.pressedDim]}
            onPress={() => switchMode(mode === 'signUp' ? 'signIn' : 'signUp')}
          >
            <Text style={styles.linkButtonText}>
              {mode === 'signUp' ? t.community.switchToSignIn : t.community.switchToSignUp}
            </Text>
          </Pressable>
        </View>
        {mode === 'signUp' && <Text style={styles.terms}>{t.community.termsNotice}</Text>}
        {footer}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  authContainer: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  heading: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.3,
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  copy: {
    color: colors.textMuted,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  // The fields sit straight on the page as white rows, like iOS Settings.
  card: {
    gap: 10,
  },
  keyInput: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderCurve: 'continuous',
    height: 52,
    paddingHorizontal: spacing.md,
    fontSize: 17,
    color: colors.text,
  },
  hint: { color: colors.textMuted, fontSize: 12 },
  terms: { color: colors.textMuted, fontSize: 11, lineHeight: 15, textAlign: 'center', paddingHorizontal: spacing.md },
  primaryButton: {
    backgroundColor: colors.ink,
    borderRadius: 28,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  primaryButtonText: { color: colors.white, fontWeight: '600', fontSize: 17 },
  linkButton: { alignItems: 'center', paddingTop: spacing.sm },
  linkButtonText: { color: colors.accent, fontWeight: '600', fontSize: 15 },
  pressedDim: { opacity: 0.6 },
  appleButton: { height: 56, width: '100%' },
  // Same size and shape as the Apple button, in white.
  emailButton: {
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
  },
  emailButtonText: { color: colors.text, fontWeight: '600', fontSize: 18, flexShrink: 1 },
  backLink: { alignSelf: 'flex-start' },
  backLinkText: { color: colors.accent, fontWeight: '600', fontSize: 16 },
  forgotLink: { alignSelf: 'flex-end' },
  forgotLinkText: { color: colors.textMuted, fontWeight: '500', fontSize: 14 },
});
