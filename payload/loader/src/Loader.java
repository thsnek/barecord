package app.barecord.payload;

import android.app.AndroidAppHelper;
import android.app.Application;
import android.content.res.AssetManager;
import de.robv.android.xposed.*;
import de.robv.android.xposed.callbacks.XC_LoadPackage.LoadPackageParam;
import java.io.File;
import java.lang.reflect.Method;
import java.util.WeakHashMap;

public final class Loader implements IXposedHookZygoteInit, IXposedHookLoadPackage {
    private static String modulePath;
    private static final WeakHashMap<Object, Boolean> attempted = new WeakHashMap<>();

    @Override public void initZygote(StartupParam startup) {
        modulePath = startup.modulePath;
    }

    @Override public void handleLoadPackage(LoadPackageParam host) {
        if (!Bundle.host(host.packageName, host.processName)) return;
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
}
