package com.rzzroza.openstream;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 3939);
        }
    }

    @Override
    protected void load() {
        super.load();
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new LiveAppBridge(this, getBridge()), "LiveApp");
        }
    }

    @Override
    public void onBackPressed() {
        if (getBridge() == null || getBridge().getWebView() == null) {
            super.onBackPressed();
            return;
        }
        if (getBridge().getWebView().getUrl() == null || !getBridge().getWebView().getUrl().startsWith("http")) {
            super.onBackPressed();
            return;
        }
        getBridge().getWebView().evaluateJavascript(
            "(function(){try{return window.openStreamBack&&window.openStreamBack()?\"1\":\"0\";}catch(e){return \"0\";}})()",
            value -> {
                if ("\"1\"".equals(value)) return;
                if (getBridge().getWebView().canGoBack()) getBridge().getWebView().goBack();
                else finish();
            });
    }
}
