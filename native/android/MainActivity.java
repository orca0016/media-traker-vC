package app.watchbox.player;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle state) {
        registerPlugin(MediaLibraryPlugin.class);
        super.onCreate(state);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (getBridge() != null && getBridge().getPlugin("MediaLibrary") != null) {
            MediaLibraryPlugin plugin = (MediaLibraryPlugin) getBridge().getPlugin("MediaLibrary").getInstance();
            if (plugin != null) plugin.incoming();
        }
    }
}