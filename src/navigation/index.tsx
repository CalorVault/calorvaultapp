import { BottomTabBarProps, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  DefaultTheme,
  LinkingOptions,
  NavigationContainer,
  useNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React, { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { QuickLogSheet } from '../components/QuickLogSheet';
import { trackScreen } from '../lib/analytics';
import {
  BowlIcon,
  ChartIcon,
  CloseIcon,
  CommunityIcon,
  HomeIcon,
  SettingsIcon,
} from '../components/NavIcons';
import { useApp } from '../context/AppContext';
import { CommunityScreen } from '../screens/CommunityScreen';
import { DayDetailScreen } from '../screens/DayDetailScreen';
import { HistoryScreen } from '../screens/HistoryScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { IntroScreen } from '../screens/IntroScreen';
import { LanguageScreen } from '../screens/LanguageScreen';
import { EditEntryScreen } from '../screens/EditEntryScreen';
import { LogFoodScreen } from '../screens/LogFoodScreen';
import { MealPlanScreen } from '../screens/MealPlanScreen';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { PaywallScreen } from '../screens/PaywallScreen';
import { PhotoCreditsScreen } from '../screens/PhotoCreditsScreen';
import { PremiumOfferScreen } from '../screens/PremiumOfferScreen';
import { RecipeDetailScreen } from '../screens/RecipeDetailScreen';
import { RecipesScreen } from '../screens/RecipesScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { ShareDayScreen } from '../screens/ShareDayScreen';
import { colors, radius, spacing } from '../theme';
import { LogFoodTab, MainTabParamList, RootStackParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

const TAB_ICON_COMPONENTS: Record<
  keyof MainTabParamList,
  React.ComponentType<{ size?: number; color: string }>
> = {
  Home: HomeIcon,
  History: ChartIcon,
  Recipes: BowlIcon,
  Community: CommunityIcon,
  Settings: SettingsIcon,
};

// The four visible tabs, split 2-and-2 with a gap in the middle for the
// floating "+" button (Settings is excluded -- it stays a valid route,
// reached from the header gear, but has no tab bar button of its own).
const VISIBLE_TAB_ORDER: (keyof MainTabParamList)[] = ['Home', 'History', 'Recipes', 'Community'];

function TabBarWithLogButton(props: BottomTabBarProps) {
  const [showQuickLog, setShowQuickLog] = useState(false);
  const { state, navigation } = props;
  const { t } = useApp();
  const tabLabels: Record<keyof MainTabParamList, string> = {
    Home: t.nav.home,
    History: t.nav.progress,
    Recipes: t.nav.recipes,
    Community: t.nav.community,
    Settings: t.common.settings,
  };

  function handleSelect(tab: LogFoodTab, opts?: { autoStartVoice?: boolean }) {
    setShowQuickLog(false);
    navigation.getParent()?.navigate('LogFood', { initialTab: tab, ...opts });
  }

  function renderTab(name: keyof MainTabParamList) {
    const route = state.routes.find((r) => r.name === name);
    if (!route) return null;
    const isFocused = state.routes[state.index]?.key === route.key;
    const Icon = TAB_ICON_COMPONENTS[name];
    const color = isFocused ? colors.accent : colors.textMuted;

    function onPress() {
      const event = navigation.emit({
        type: 'tabPress',
        target: route!.key,
        canPreventDefault: true,
      });
      if (!isFocused && !event.defaultPrevented) {
        navigation.navigate(name as never);
      }
    }

    return (
      <Pressable key={name} style={styles.tabItem} onPress={onPress}>
        <Icon size={22} color={color} />
        <Text style={[styles.tabLabel, { color }]}>{tabLabels[name]}</Text>
      </Pressable>
    );
  }

  const [left1, left2, right1, right2] = VISIBLE_TAB_ORDER;

  return (
    <View>
      <SafeAreaView edges={['bottom']} style={styles.tabBar}>
        <View style={styles.tabGroup}>
          {renderTab(left1)}
          {renderTab(left2)}
        </View>
        <View style={styles.centerGap} />
        <View style={styles.tabGroup}>
          {renderTab(right1)}
          {renderTab(right2)}
        </View>
      </SafeAreaView>
      <Pressable
        style={styles.centerButton}
        onPress={() => setShowQuickLog(true)}
        hitSlop={8}
        accessibilityLabel={t.nav.logFood}
        accessibilityRole="button"
      >
        <View style={styles.plusBarH} />
        <View style={styles.plusBarV} />
      </Pressable>
      <QuickLogSheet
        visible={showQuickLog}
        onClose={() => setShowQuickLog(false)}
        onSelect={handleSelect}
      />
    </View>
  );
}

function MainTabs() {
  return (
    <Tab.Navigator
      tabBar={(props) => <TabBarWithLogButton {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="History" component={HistoryScreen} />
      <Tab.Screen name="Recipes" component={RecipesScreen} />
      <Tab.Screen name="Community" component={CommunityScreen} />
      {/* Settings stays reachable (the header gear on Home/Recipes/Community
          navigates here) via navigation.navigate, but the custom tab bar
          above only renders buttons for VISIBLE_TAB_ORDER, so it has no
          button of its own. */}
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

// `overPhoto`: a white button that stays visible on top of a picture.
function ModalCloseButton({ onPress, overPhoto }: { onPress: () => void; overPhoto?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      style={({ pressed }) => [
        styles.modalCloseButton,
        overPhoto && styles.modalCloseButtonOverPhoto,
        pressed && styles.modalCloseButtonPressed,
      ]}
      accessibilityLabel="Close"
      accessibilityRole="button"
    >
      <CloseIcon size={16} color={overPhoto ? colors.text : colors.textMuted} />
    </Pressable>
  );
}

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.background,
    card: colors.surface,
    border: colors.border,
    primary: colors.primary,
    text: colors.text,
  },
};

// Lets an "add me" invite link (calorvault://add-friend/<username>) jump
// straight to the Community tab with that username ready to add, instead of
// the recipient having to type it in by hand.
const linking: LinkingOptions<RootStackParamList> = {
  prefixes: ['calorvault://'],
  config: {
    screens: {
      Main: {
        screens: {
          Community: 'add-friend/:pendingFriendUsername',
        },
      },
    },
  },
};

export function RootNavigator() {
  const { loading, profile, t } = useApp();
  const [showIntro, setShowIntro] = useState(true);
  // Set when setup finishes in this session, to show the free-trial offer once.
  const [offerPending, setOfferPending] = useState(false);
  const finishOffer = useCallback(() => setOfferPending(false), []);

  // Counts which screens are opened (screen names only) for usage analytics.
  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  const lastScreen = useRef<string | undefined>(undefined);
  const trackCurrentScreen = useCallback(() => {
    const name = navigationRef.getCurrentRoute()?.name;
    if (name && name !== lastScreen.current) {
      lastScreen.current = name;
      trackScreen(name);
    }
  }, [navigationRef]);

  if (showIntro) {
    return <IntroScreen onFinish={() => setShowIntro(false)} />;
  }

  if (loading) return null;

  // Setup first, then the free-trial offer. An account is only asked for when
  // someone opens Community, the one part of the app that needs it.
  if (!profile) {
    return <OnboardingScreen onComplete={() => setOfferPending(true)} />;
  }
  if (offerPending) {
    return <PremiumOfferScreen onDone={finishOffer} />;
  }

  return (
    <NavigationContainer
      ref={navigationRef}
      theme={navTheme}
      linking={linking}
      onReady={trackCurrentScreen}
      onStateChange={trackCurrentScreen}
    >
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Main" component={MainTabs} />
        <Stack.Screen
          name="DayDetail"
          component={DayDetailScreen}
          // The back button names the page it goes back to (otherwise iOS
          // shows the hidden tab screen's name, "Main").
          options={{ headerShown: true, title: t.nav.dayDetail, headerBackTitle: t.nav.progress }}
        />
        <Stack.Screen
          name="LogFood"
          component={LogFoodScreen}
          options={({ navigation }) => ({
            headerShown: true,
            title: t.nav.logFood,
            presentation: 'modal',
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.text,
            headerLeft: () => (
              <ModalCloseButton onPress={() => navigation.goBack()} />
            ),
          })}
        />
        <Stack.Screen
          name="EditEntry"
          component={EditEntryScreen}
          options={({ navigation }) => ({
            headerShown: true,
            title: t.editEntry.title,
            presentation: 'modal',
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.text,
            headerLeft: () => (
              <ModalCloseButton onPress={() => navigation.goBack()} />
            ),
          })}
        />
        <Stack.Screen
          name="RecipeDetail"
          component={RecipeDetailScreen}
          options={({ navigation }) => ({
            headerShown: true,
            title: '',
            presentation: 'modal',
            // The photo runs to the top, with the close button on it.
            headerTransparent: true,
            headerShadowVisible: false,
            headerTintColor: colors.text,
            headerLeft: () => (
              <ModalCloseButton overPhoto onPress={() => navigation.goBack()} />
            ),
          })}
        />
        <Stack.Screen
          name="MealPlan"
          component={MealPlanScreen}
          options={({ navigation }) => ({
            headerShown: true,
            title: '',
            presentation: 'modal',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerLeft: () => (
              <ModalCloseButton onPress={() => navigation.goBack()} />
            ),
          })}
        />
        <Stack.Screen
          name="Paywall"
          component={PaywallScreen}
          options={({ navigation }) => ({
            headerShown: true,
            title: '',
            presentation: 'modal',
            headerStyle: { backgroundColor: colors.surface },
            headerShadowVisible: false,
            headerTintColor: colors.text,
            headerLeft: () => (
              <ModalCloseButton onPress={() => navigation.goBack()} />
            ),
          })}
        />
        <Stack.Screen
          name="PhotoCredits"
          component={PhotoCreditsScreen}
          options={{ headerShown: true, title: t.settings.photoCredits, headerBackTitle: t.settings.title }}
        />
        <Stack.Screen
          name="Language"
          component={LanguageScreen}
          options={{ headerShown: true, title: t.settings.languageSection, headerBackTitle: t.settings.title }}
        />
        <Stack.Screen
          name="ShareDay"
          component={ShareDayScreen}
          options={({ navigation }) => ({
            headerShown: true,
            title: '',
            presentation: 'modal',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerLeft: () => (
              <ModalCloseButton onPress={() => navigation.goBack()} />
            ),
          })}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  modalCloseButton: {
    width: 30,
    height: 30,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.sm,
  },
  modalCloseButtonOverPhoto: {
    width: 32,
    height: 32,
    backgroundColor: 'rgba(255,255,255,0.92)',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  modalCloseButtonPressed: {
    opacity: 0.6,
  },
  tabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(60,60,67,0.29)',
    paddingTop: 6,
  },
  tabGroup: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-evenly',
  },
  centerGap: {
    width: 64,
  },
  tabItem: {
    alignItems: 'center',
    gap: 2,
    paddingBottom: spacing.xs,
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '500',
  },
  // The "+" sits inside the bar, level with the tab icons.
  centerButton: {
    position: 'absolute',
    alignSelf: 'center',
    top: 3,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusBarH: {
    position: 'absolute',
    width: 16,
    height: 2.5,
    borderRadius: 1.25,
    backgroundColor: colors.white,
  },
  plusBarV: {
    position: 'absolute',
    width: 2.5,
    height: 16,
    borderRadius: 1.25,
    backgroundColor: colors.white,
  },
});
