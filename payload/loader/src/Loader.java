package app.barecord.payload;

import android.app.AndroidAppHelper;
import android.app.Application;
import android.content.res.AssetManager;
import android.content.res.Resources;
import de.robv.android.xposed.*;
import de.robv.android.xposed.callbacks.XC_LoadPackage.LoadPackageParam;
import java.io.File;
import java.io.IOException;
import java.lang.reflect.Method;
import java.util.WeakHashMap;

public final class Loader implements IXposedHookZygoteInit, IXposedHookLoadPackage {
    private static String modulePath;
    private static final WeakHashMap<Object, Boolean> attempted = new WeakHashMap<>();
    private static boolean resourcesHooked;
    private static boolean trackersHooked;

    @Override public void initZygote(StartupParam startup) {
        modulePath = startup.modulePath;
    }

    @Override public void handleLoadPackage(LoadPackageParam host) {
        if (!Bundle.host(host.packageName, host.processName)) return;
        hookRepackagedResources(host.packageName);
        hookTrackers(host.classLoader);
        try {
            // Concrete ReactInstance delegate in the 359024 merged ARM64 APK.
            Class<?> type = host.classLoader.loadClass("h8.d");
            if (!host.classLoader.loadClass("com.facebook.react.bridge.JSBundleLoaderDelegate")
                    .isAssignableFrom(type)) return;
            Method assets = type.getDeclaredMethod("loadScriptFromAssets",
                    AssetManager.class, String.class, boolean.class);
            Method file = type.getDeclaredMethod("loadScriptFromFile",
                    String.class, String.class, boolean.class);
            XC_MethodHook hook = new XC_MethodHook() {
                @Override protected void beforeHookedMethod(MethodHookParam call) {
                    try {
                        boolean asset = assets.equals(call.method);
                        if (!Bundle.main(asset, (String) call.args[asset ? 1 : 0])) return;
                        Application app = AndroidAppHelper.currentApplication();
                        if (app == null || app.getPackageManager()
                                .getPackageInfo(host.packageName, 0).versionCode != 359024) {
                            XposedBridge.log("Barecord: unavailable app or unsupported version");
                            return;
                        }
                        synchronized (attempted) {
                            if (attempted.put(call.thisObject, true) != null) return;
                        }
                        File script = Bundle.extract(modulePath, app.getCodeCacheDir());
                        String path = script.getAbsolutePath();
                        XposedBridge.invokeOriginalMethod(file, call.thisObject,
                                new Object[] {path, path, call.args[2]});
                        XposedBridge.log("Barecord: submitted prelude");
                    } catch (Throwable failure) {
                        // Never suppress, retry or replace the host's own load.
                        XposedBridge.log("Barecord: prelude skipped " + failure.getClass().getName());
                    }
                }
            };
            XposedBridge.hookMethod(assets, hook);
            XposedBridge.hookMethod(file, hook);
            XposedBridge.log("Barecord: delegate hooks installed");
        } catch (Throwable failure) {
            XposedBridge.log("Barecord: delegate unavailable " + failure.getClass().getName());
        }
    }

    private static synchronized void hookRepackagedResources(String hostPackage) {
        if (resourcesHooked || "com.discord".equals(hostPackage)) return;
        try {
            String prefix = hostPackage + ":";
            XposedHelpers.findAndHookMethod(
                    Resources.class, "getIdentifier",
                    String.class, String.class, String.class,
                    new XC_MethodHook() {
                        @Override protected void beforeHookedMethod(MethodHookParam call) {
                            if (hostPackage.equals(call.args[2])) {
                                call.args[2] = "com.discord";
                            }
                            if (call.args[0] instanceof String) {
                                String name = (String) call.args[0];
                                if (name.startsWith(prefix)) {
                                    call.args[0] = "com.discord:" + name.substring(prefix.length());
                                }
                            }
                        }
                    });
            resourcesHooked = true;
            XposedBridge.log("Barecord: resource package hook installed");
        } catch (Throwable failure) {
            XposedBridge.log("Barecord: resource package hook unavailable " + failure.getClass().getName());
        }
    }

    // Neutralize Google Analytics, Firebase Analytics, Ad ID, AdServices,
    // Play Install Referrer, Play Billing, Play In-App Review, AppsFlyer,
    // and Sentry inside Discord without touching FCM push notifications.
    private static synchronized void hookTrackers(ClassLoader cl) {
        if (trackersHooked) return;
        trackersHooked = true;
        int installed = 0;

        // Google Analytics (separate stack from Firebase)
        installed += hookAllNoOp(cl, "com.google.android.gms.analytics.Tracker", "send");
        installed += hookAllReturn(cl, "com.google.android.gms.analytics.GoogleAnalytics", "getAppOptOut", Boolean.TRUE);
        installed += hookAllForceArg(cl, "com.google.android.gms.analytics.GoogleAnalytics", "setAppOptOut", 0, Boolean.TRUE);

        // Firebase Analytics / Measurement (FCM Messaging is untouched)
        installed += hookAllNoOp(cl, "com.google.firebase.analytics.FirebaseAnalytics",
                "logEvent", "setUserProperty", "setUserId", "setDefaultEventParameters", "setConsent");
        installed += hookAllForceArg(cl, "com.google.firebase.analytics.FirebaseAnalytics",
                "setAnalyticsCollectionEnabled", 0, Boolean.FALSE);

        // Google Advertising ID
        installed += hookAllThrow(cl, "com.google.android.gms.ads.identifier.AdvertisingIdClient",
                "getAdvertisingIdInfo", new IOException("Disabled by Barecord"));

        // Android AdServices Measurement / AdId / Topics
        installed += hookAllNoOp(cl, "android.adservices.measurement.MeasurementManager",
                "registerSource", "registerTrigger", "registerWebSource", "registerWebTrigger");
        installed += hookAllNoOp(cl, "android.adservices.adid.AdIdManager", "getAdId");
        installed += hookAllNoOp(cl, "android.adservices.topics.TopicsManager", "getTopics");

        // Google Play Install Referrer
        installed += hookAllNoOp(cl, "com.android.installreferrer.api.InstallReferrerClientImpl", "startConnection");

        // Google Play Billing (Nitro / Orbs / Shop IAPs — startConnection is void)
        installed += hookAllNoOp(cl, "com.android.billingclient.api.BillingClientImpl", "startConnection");

        // AppsFlyer attribution & analytics (init returns this for chaining)
        installed += hookAllReturnThis(cl, "com.appsflyer.AppsFlyerLib", "init");
        installed += hookAllNoOp(cl, "com.appsflyer.AppsFlyerLib",
                "start", "logEvent", "sendPushNotificationData", "setCustomerUserId", "setAdditionalData");
        try {
            Class<?> af = cl.loadClass("com.appsflyer.AppsFlyerLib");
            Object inst = af.getMethod("getInstance").invoke(null);
            if (inst != null && inst.getClass() != af) {
                installed += hookAllReturnThis(inst.getClass(), "init");
                installed += hookAllNoOp(inst.getClass(),
                        "start", "logEvent", "sendPushNotificationData", "setCustomerUserId", "setAdditionalData");
            }
        } catch (Throwable ignored) { }

        // Sentry crash & telemetry SDK (no-oping init keeps built-in NoOpHub so RNSentry calls safely return EMPTY_ID)
        installed += hookAllNoOp(cl, "io.sentry.android.core.SentryAndroid", "init");
        installed += hookAllNoOp(cl, "io.sentry.Sentry", "init");

        XposedBridge.log("Barecord: tracker hooks installed (" + installed + ")");
    }

    private static int hookAllReturnThis(ClassLoader cl, String className, String... methods) {
        try {
            return hookAllReturnThis(cl.loadClass(className), methods);
        } catch (Throwable ignored) {
            return 0;
        }
    }

    private static int hookAllReturnThis(Class<?> type, String... methods) {
        int count = 0;
        XC_MethodHook retThis = new XC_MethodHook() {
            @Override protected void beforeHookedMethod(MethodHookParam call) {
                call.setResult(call.thisObject);
            }
        };
        for (String name : methods) {
            try {
                if (!XposedBridge.hookAllMethods(type, name, retThis).isEmpty()) count++;
            } catch (Throwable ignored) { }
        }
        return count;
    }

    private static int hookAllNoOp(ClassLoader cl, String className, String... methods) {
        try {
            return hookAllNoOp(cl.loadClass(className), methods);
        } catch (Throwable ignored) {
            return 0;
        }
    }

    private static int hookAllNoOp(Class<?> type, String... methods) {
        int count = 0;
        XC_MethodHook noOp = XC_MethodReplacement.DO_NOTHING;
        for (String name : methods) {
            try {
                if (!XposedBridge.hookAllMethods(type, name, noOp).isEmpty()) count++;
            } catch (Throwable ignored) { }
        }
        return count;
    }

    private static int hookAllReturn(ClassLoader cl, String className, String method, final Object value) {
        try {
            Class<?> type = cl.loadClass(className);
            return XposedBridge.hookAllMethods(type, method, XC_MethodReplacement.returnConstant(value)).isEmpty() ? 0 : 1;
        } catch (Throwable ignored) {
            return 0;
        }
    }

    private static int hookAllForceArg(ClassLoader cl, String className, String method, final int index, final Object value) {
        try {
            Class<?> type = cl.loadClass(className);
            return XposedBridge.hookAllMethods(type, method, new XC_MethodHook() {
                @Override protected void beforeHookedMethod(MethodHookParam call) {
                    if (call.args != null && call.args.length > index) call.args[index] = value;
                }
            }).isEmpty() ? 0 : 1;
        } catch (Throwable ignored) {
            return 0;
        }
    }

    private static int hookAllThrow(ClassLoader cl, String className, String method, final Throwable error) {
        try {
            Class<?> type = cl.loadClass(className);
            return XposedBridge.hookAllMethods(type, method, new XC_MethodHook() {
                @Override protected void beforeHookedMethod(MethodHookParam call) {
                    call.setThrowable(error);
                }
            }).isEmpty() ? 0 : 1;
        } catch (Throwable ignored) {
            return 0;
        }
    }
}
