import { useEffect, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { can } from '../../calendar/permissions';
import type { PendingInvite } from '../../data';
import { formatInviteCode } from '../../model/inviteCode';
import { Role, type InviteEntry } from '../../model/mealPlan';
import { Button } from '../components/Button';
import { InviteCodeForm } from '../components/InviteCodeForm';
import { VerifyNotice, type VerifyLink } from '../components/VerifyNotice';
import { EdgeSwipeBack } from '../components/gestures';
import { Paws } from '../components/Paws';
import { Tap } from '../components/Tap';
import { t, type TextKey } from '../i18n';
import { CheckIcon, ChevronIcon, SlidersIcon } from '../icons';
import type { People, Person } from '../people';
import { cjkText, colors, fonts } from '../theme';

type MembersScreenProps = {
  people: People;
  myEmail: string | null;
  emailVerified: boolean;
  verifyLink: VerifyLink;
  pendingInvite: PendingInvite | null; // the invite waiting to be accepted
  onBack: () => void;
  onInvite: (email: string) => void;
  onCancelInvite: (email: string) => void;
  onShareInvite: (invite: PendingInvite) => void;
  findInviteByCode: (code: string) => Promise<InviteEntry | null>;
  onJoin: (invite: InviteEntry) => void; // found by its code; asks before switching
  onRole: (role: Role.Editor | Role.Viewer) => void;
  onStopSharing: () => void;
  onLeave: () => void;
  onOpenSettings: () => void;
};

const roleKey: Record<Role, TextKey> = {
  [Role.Owner]: 'roleOwner',
  [Role.Editor]: 'roleEditor',
  [Role.Viewer]: 'roleViewer',
};

// The design's "Who's at the table": the two of you at the table, what the other person may do, and
// inviting someone when the seat is empty. The owner manages sharing; an editor or viewer may leave.
export function MembersScreen(props: MembersScreenProps) {
  const { people, pendingInvite, onBack } = props;
  const { me, partner, myRole, partnerRole } = people;
  const insets = useSafeAreaInsets();
  const owner = can(myRole, 'manageSharing');
  const [asking, setAsking] = useState<'stop' | 'leave' | null>(null);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (asking) setAsking(null);
      else onBack();
      return true;
    });
    return () => sub.remove();
  }, [asking, onBack]);

  const mySubtitle = owner || !myRole ? t('you') : t('youWithRole', { role: t(roleKey[myRole]) });

  return (
    <EdgeSwipeBack style={styles.page} onBack={onBack}>
      <KeyboardAvoidingView
        style={[styles.fill, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}
        behavior="padding"
      >
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
          <View style={styles.topBar}>
            <Tap accessibilityRole="button" onPress={onBack} style={styles.back}>
              <ChevronIcon direction="left" size={22} color={colors.ink} />
              <Text style={styles.backText}>{t('backToCalendar')}</Text>
            </Tap>
            <Tap
              accessibilityRole="button"
              accessibilityLabel={t('settingsTitle')}
              onPress={props.onOpenSettings}
              style={styles.settings}
            >
              <SlidersIcon size={24} color={colors.ink} />
            </Tap>
          </View>
          <Text accessibilityRole="header" style={styles.title}>
            {t('whosAtTheTable')}
          </Text>

          <View style={styles.table}>
            {/* The table cloth both of you sit at. */}
            <View style={[styles.cloth, { backgroundColor: colors.selected }]}>
              <View style={[styles.clothLine, { backgroundColor: colors.clothLine, top: 7 }]} />
              <View style={[styles.clothLine, { backgroundColor: colors.clothLine, top: 95 }]} />
            </View>
            <Seat person={me} subtitle={mySubtitle} style={styles.mySeat} />
            {partner ? (
              <>
                <Seat person={partner} subtitle={partnerRole ? t(roleKey[partnerRole]) : ''} style={styles.theirSeat} />
                <Paws top={142} width={58} />
              </>
            ) : (
              <View style={styles.emptySeat}>
                <Text style={styles.emptySeatText}>{pendingInvite ? t('inviteSent') : t('emptySeat')}</Text>
              </View>
            )}
          </View>

          {owner && partner && (
            <View style={styles.section}>
              <Text accessibilityRole="header" style={styles.heading}>
                {t('whatCanTheyDo', { name: partner.name })}
              </Text>
              <RoleChoices role={partnerRole} onRole={props.onRole} />
              <Button
                label={t('stopSharing')}
                variant="danger"
                onPress={() => setAsking('stop')}
                style={styles.endButton}
              />
            </View>
          )}

          {owner && !partner && (
            <InviteForm
              // A fresh form once an invite is sent or cancelled, without the last note.
              key={pendingInvite?.email ?? ''}
              myEmail={props.myEmail}
              emailVerified={props.emailVerified}
              verifyLink={props.verifyLink}
              pendingInvite={pendingInvite}
              onInvite={props.onInvite}
              onCancelInvite={props.onCancelInvite}
              onShareInvite={props.onShareInvite}
              findInviteByCode={props.findInviteByCode}
              onJoin={props.onJoin}
            />
          )}

          {can(myRole, 'leave') && (
            <View style={styles.section}>
              <Button
                label={t('leaveCalendar')}
                variant="danger"
                onPress={() => setAsking('leave')}
                style={styles.endButton}
              />
            </View>
          )}
        </ScrollView>

        {asking === 'stop' && partner && (
          <Confirm
            title={t('stopSharingTitle', { name: partner.name })}
            line={t('stopSharingLine', { name: partner.name })}
            keepLabel={t('keepSharing')}
            goLabel={t('stopSharing')}
            onKeep={() => setAsking(null)}
            onGo={() => {
              setAsking(null);
              props.onStopSharing();
            }}
          />
        )}
        {asking === 'leave' && (
          <Confirm
            title={t('leaveTitle')}
            line={t('leaveLine')}
            keepLabel={t('stay')}
            goLabel={t('leave')}
            onKeep={() => setAsking(null)}
            onGo={() => {
              setAsking(null);
              props.onLeave();
            }}
          />
        )}
      </KeyboardAvoidingView>
    </EdgeSwipeBack>
  );
}

// A place at the table: the design's double-ring card with the person's initial on its corner.
function Seat({ person, subtitle, style }: { person: Person; subtitle: string; style: object }) {
  return (
    <View style={[styles.seat, style]} accessible accessibilityLabel={`${person.name}, ${subtitle}`}>
      <View style={[styles.seatRing, { borderColor: person.dot }]}>
        <View style={styles.seatLine}>
          <Text numberOfLines={1} style={[styles.seatName, cjkText(person.name)]}>
            {person.name}
          </Text>
          {subtitle ? <Text style={styles.seatSub}>{subtitle}</Text> : null}
        </View>
      </View>
      <View style={[styles.seatInitial, { backgroundColor: person.dot }]}>
        <Text style={[styles.seatInitialText, { color: person.dotInk }]}>{person.initial}</Text>
      </View>
    </View>
  );
}

// The choice moves at once; the saved role follows when the change comes back from the calendar.
function RoleChoices({ role, onRole }: { role: Role | null; onRole: (role: Role.Editor | Role.Viewer) => void }) {
  const [picked, setPicked] = useState(role);
  useEffect(() => setPicked(role), [role]);
  return (
    <View accessibilityRole="radiogroup" style={styles.roles}>
      {([Role.Editor, Role.Viewer] as const).map((choice) => (
        <RoleChoice
          key={choice}
          role={choice}
          on={picked === choice}
          onPick={() => {
            if (picked === choice) return;
            setPicked(choice);
            onRole(choice);
          }}
        />
      ))}
    </View>
  );
}

function RoleChoice({ role, on, onPick }: { role: Role.Editor | Role.Viewer; on: boolean; onPick: () => void }) {
  return (
    <Tap
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      onPress={onPick}
      scale={0.98}
      style={[[styles.role, { backgroundColor: colors.page }], on && [styles.roleOn, { borderColor: colors.primary }]]}
    >
      <View style={styles.roleText}>
        <Text style={styles.roleLabel}>{t(roleKey[role])}</Text>
        <Text style={styles.roleLine}>{t(role === Role.Editor ? 'roleEditorLine' : 'roleViewerLine')}</Text>
      </View>
      <View style={[styles.radio, on && { borderColor: colors.primary, backgroundColor: colors.primary }]}>
        {on && <CheckIcon size={14} color={colors.onDark} />}
      </View>
    </Tap>
  );
}

const EMAIL = /^\S+@\S+\.\S+$/;

function InviteForm(props: {
  myEmail: string | null;
  emailVerified: boolean;
  verifyLink: VerifyLink;
  pendingInvite: PendingInvite | null;
  onInvite: (email: string) => void;
  onCancelInvite: (email: string) => void;
  onShareInvite: (invite: PendingInvite) => void;
  findInviteByCode: (code: string) => Promise<InviteEntry | null>;
  onJoin: (invite: InviteEntry) => void;
}) {
  const { myEmail, pendingInvite } = props;
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');

  if (pendingInvite) {
    const { email: invitee, code } = pendingInvite;
    return (
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>
          {t('inviteSent')}
        </Text>
        {/* An invite made before codes existed has none. */}
        <Text style={styles.line}>{t(code ? 'waitingShare' : 'waitingFor', { email: invitee })}</Text>
        {code && (
          <View style={[styles.code, { backgroundColor: colors.page }]}>
            <Text style={styles.label}>{t('inviteCode')}</Text>
            <Text selectable style={styles.codeText}>
              {formatInviteCode(code)}
            </Text>
            <Text style={[styles.line, styles.codeLine]}>{t('inviteCodeLine', { email: invitee })}</Text>
          </View>
        )}
        {/* The app sends no email, so the owner passes the invite on through any app. */}
        <Button label={t('shareInvite')} variant="outline" onPress={() => props.onShareInvite(pendingInvite)} />
        <Button label={t('cancelInvite')} variant="text" onPress={() => props.onCancelInvite(invitee)} />
      </View>
    );
  }

  const send = () => {
    const address = email.trim();
    if (!EMAIL.test(address)) return setNote(t('emailFormat'));
    // Prevent the one mistake the app can see: inviting yourself.
    if (myEmail && address.toLowerCase() === myEmail.toLowerCase()) return setNote(t('ownEmail'));
    props.onInvite(address);
    setEmail('');
    setNote(t('inviteSentTo', { email: address }));
  };

  return (
    <View style={styles.section}>
      <View style={styles.inviteIntro}>
        <Text accessibilityRole="header" style={styles.heading}>
          {t('inviteTitle')}
        </Text>
        <Text style={styles.line}>{t('inviteLine')}</Text>
      </View>
      {/* Said before they type, not after Send fails: Security Rules need a verified email (#17). */}
      {!props.emailVerified && myEmail && (
        <VerifyNotice
          title={t('inviteVerifyFirst')}
          line={t('inviteVerifyBefore', { email: myEmail })}
          link={props.verifyLink}
        />
      )}
      <Text style={styles.label}>{t('email')}</Text>
      <TextInput
        accessibilityLabel={t('email')}
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          setNote('');
        }}
        onSubmitEditing={send}
        placeholder="name@example.com"
        placeholderTextColor={colors.inkMuted}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        returnKeyType="send"
        style={styles.input}
      />
      <Button label={t('sendInvite')} onPress={send} />
      {note ? (
        <Text accessibilityRole="alert" style={styles.note}>
          {note}
        </Text>
      ) : null}
      {/* Someone who signed up first, or with another email than the invited one. */}
      <View style={styles.joinSomeone}>
        <View style={styles.inviteIntro}>
          <Text accessibilityRole="header" style={styles.heading}>
            {t('joinSomeoneTitle')}
          </Text>
          {myEmail && <Text style={styles.line}>{t('joinSomeoneLine', { email: myEmail })}</Text>}
        </View>
        <InviteCodeForm findInvite={props.findInviteByCode} onFound={props.onJoin} />
      </View>
    </View>
  );
}

function Confirm(props: {
  title: string;
  line: string;
  keepLabel: string;
  goLabel: string;
  onKeep: () => void;
  onGo: () => void;
}) {
  return (
    <View style={styles.layer}>
      <Pressable
        style={styles.backdrop}
        accessibilityRole="button"
        accessibilityLabel={props.keepLabel}
        onPress={props.onKeep}
      />
      <View style={styles.dialog} accessibilityViewIsModal accessibilityRole="alert">
        <Text accessibilityRole="header" style={styles.dialogTitle}>
          {props.title}
        </Text>
        <Text style={styles.dialogLine}>{props.line}</Text>
        <Button label={props.keepLabel} onPress={props.onKeep} />
        <Button label={props.goLabel} variant="danger" onPress={props.onGo} />
      </View>
    </View>
  );
}

const card = {
  borderWidth: 1,
  borderColor: colors.line,
  borderRadius: 28,
  backgroundColor: colors.card,
  shadowColor: colors.shadowCard,
  shadowOpacity: 0.2,
  shadowRadius: 7,
  shadowOffset: { width: 0, height: 6 },
  elevation: 5,
} as const;

const styles = StyleSheet.create({
  page: { ...StyleSheet.absoluteFill, zIndex: 20, elevation: 20, backgroundColor: colors.card },
  fill: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginRight: 14 },
  settings: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  back: {
    alignSelf: 'flex-start',
    height: 44,
    marginLeft: 14,
    paddingRight: 8,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  backText: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.ink },
  title: {
    marginTop: 12,
    marginHorizontal: 24,
    fontFamily: fonts.displayBold,
    fontSize: 30,
    lineHeight: 38,
    color: colors.ink,
  },
  table: { height: 246, marginTop: 12 },
  cloth: { position: 'absolute', left: 0, right: 0, top: 72, height: 104, backgroundColor: colors.selected },
  clothLine: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: colors.clothLine },
  seat: { ...card, position: 'absolute', height: 92, padding: 3 },
  mySeat: { left: 24, top: 20, width: 236 },
  theirSeat: { right: 44, top: 132, width: 210 },
  seatRing: { flex: 1, borderWidth: 2, borderRadius: 24 },
  seatLine: {
    flex: 1,
    margin: 7,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatName: { fontFamily: fonts.bodyBold, fontSize: 20, lineHeight: 25, color: colors.ink },
  seatSub: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.inkSoft },
  seatInitial: {
    position: 'absolute',
    left: -9,
    top: -9,
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 3,
    borderColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatInitialText: { fontFamily: fonts.bodyBold, fontSize: 16 },
  emptySeat: {
    position: 'absolute',
    right: 24,
    top: 132,
    width: 230,
    height: 92,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.outline,
    borderRadius: 28,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptySeatText: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.inkSoft },
  section: { paddingTop: 20, paddingHorizontal: 24, gap: 12 },
  heading: { fontFamily: fonts.bodyBold, fontSize: 18, lineHeight: 24, color: colors.ink },
  line: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.inkSoft },
  roles: { gap: 10 },
  role: {
    minHeight: 72,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: colors.page,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  roleOn: { backgroundColor: colors.card, borderWidth: 2, borderColor: colors.primary },
  roleText: { flex: 1, gap: 2 },
  roleLabel: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 21, color: colors.ink },
  roleLine: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.inkSoft },
  radio: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: colors.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteIntro: { gap: 4 },
  joinSomeone: { marginTop: 16, gap: 10 },
  code: { paddingVertical: 16, paddingHorizontal: 18, borderRadius: 28, alignItems: 'center', gap: 4 },
  codeText: { fontFamily: fonts.bodyBold, fontSize: 28, lineHeight: 36, letterSpacing: 2, color: colors.ink },
  codeLine: { textAlign: 'center' },
  label: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink },
  input: {
    height: 52,
    paddingHorizontal: 18,
    borderWidth: 1.5,
    borderColor: colors.outline,
    borderRadius: 26,
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.ink,
  },
  note: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
  // Only as wide as its words, like Sign out, so a stray tap beside it does nothing.
  endButton: { alignSelf: 'center' },
  layer: { ...StyleSheet.absoluteFill, zIndex: 5, alignItems: 'center', justifyContent: 'center' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  dialog: {
    width: 326,
    paddingTop: 24,
    paddingHorizontal: 22,
    paddingBottom: 14,
    borderRadius: 32,
    backgroundColor: colors.card,
    gap: 4,
  },
  dialogTitle: { fontFamily: fonts.bodyBold, fontSize: 20, lineHeight: 26, color: colors.ink, textAlign: 'center' },
  dialogLine: {
    marginTop: 4,
    marginBottom: 16,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.inkSoft,
    textAlign: 'center',
  },
});
