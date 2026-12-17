package app.watchbox.player;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ActivityInfo;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.util.Base64;
import android.util.Size;
import android.view.View;
import android.view.WindowManager;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;

@CapacitorPlugin(name = "MediaLibrary", permissions = {
    @Permission(alias = "video", strings = { Manifest.permission.READ_MEDIA_VIDEO }),
    @Permission(alias = "image", strings = { Manifest.permission.READ_MEDIA_IMAGES }),
    @Permission(alias = "legacy", strings = { Manifest.permission.READ_EXTERNAL_STORAGE }),
    @Permission(alias = "selected", strings = { Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED })
})
public class MediaLibraryPlugin extends Plugin {
    private boolean granted(String type) {
        if (Build.VERSION.SDK_INT >= 33) {
            String permission = "image".equals(type) ? Manifest.permission.READ_MEDIA_IMAGES : Manifest.permission.READ_MEDIA_VIDEO;
            if (has(permission)) return true;
            return Build.VERSION.SDK_INT >= 34 && has(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED);
        }
        return has(Manifest.permission.READ_EXTERNAL_STORAGE);
    }

    private boolean has(String permission) {
        return ContextCompat.checkSelfPermission(getContext(), permission) == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void checkAccess(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", granted(call.getString("type", "video")));
        call.resolve(result);
    }

    @PluginMethod
    public void getMedia(PluginCall call) {
        String type = call.getString("type", "video");
        if (granted(type)) { readMedia(call, type); return; }
        if (Build.VERSION.SDK_INT >= 34) {
            requestPermissionForAliases(new String[] { type, "selected" }, call, "mediaPermission");
        } else {
            requestPermissionForAlias(Build.VERSION.SDK_INT >= 33 ? type : "legacy", call, "mediaPermission");
        }
    }

    @PermissionCallback
    private void mediaPermission(PluginCall call) {
        String type = call.getString("type", "video");
        if (granted(type)) readMedia(call, type);
        else call.reject("Media permission denied");
    }

    private void readMedia(PluginCall call, String type) {
        boolean image = "image".equals(type);
        Uri base = image ? MediaStore.Images.Media.EXTERNAL_CONTENT_URI : MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
        String[] columns = image
            ? new String[] { "_id", "_display_name", "_size", "date_added", "bucket_display_name" }
            : new String[] { "_id", "_display_name", "_size", "date_added", "bucket_display_name", "duration" };
        JSArray items = new JSArray();
        try (Cursor cursor = getContext().getContentResolver().query(base, columns, null, null, "date_added DESC")) {
            if (cursor != null) while (cursor.moveToNext()) {
                long id = cursor.getLong(0);
                JSObject item = new JSObject();
                item.put("id", id);
                item.put("uri", android.content.ContentUris.withAppendedId(base, id).toString());
                item.put("name", cursor.getString(1));
                item.put("size", cursor.getLong(2));
                item.put("added", cursor.getLong(3));
                item.put("folder", cursor.getString(4) == null ? "" : cursor.getString(4));
                if (!image) item.put("duration", cursor.getLong(5) / 1000.0);
                items.put(item);
            }
            JSObject result = new JSObject();
            result.put("items", items);
            call.resolve(result);
        } catch (Exception e) { call.reject("Cannot read media", e); }
    }

    private JSObject info(Uri uri) {
        JSObject result = new JSObject();
        String name = uri.getLastPathSegment();
        long size = 0;
        try (Cursor c = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                if (!c.isNull(0)) name = c.getString(0);
                if (!c.isNull(1)) size = c.getLong(1);
            }
        } catch (Exception ignored) {}
        result.put("name", name == null ? "media" : name);
        result.put("size", size);
        return result;
    }

    @PluginMethod
    public void getInfo(PluginCall call) {
        String uri = call.getString("uri");
        if (uri == null) { call.reject("Missing uri"); return; }
        call.resolve(info(Uri.parse(uri)));
    }

    @PluginMethod
    public void pickFiles(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, call.getBoolean("multiple", false));
        JSArray types = call.getArray("mimeTypes");
        if (types != null && types.length() > 0) {
            ArrayList<String> values = new ArrayList<>();
            for (int i = 0; i < types.length(); i++) values.add(types.optString(i));
            intent.putExtra(Intent.EXTRA_MIME_TYPES, values.toArray(new String[0]));
        }
        startActivityForResult(call, intent, "filesPicked");
    }

    private void addFile(JSArray files, Uri uri) {
        try {
            getContext().getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (Exception ignored) {}
        JSObject item = info(uri);
        item.put("uri", uri.toString());
        files.put(item);
    }

    @ActivityCallback
    private void filesPicked(PluginCall call, androidx.activity.result.ActivityResult result) {
        if (call == null) return;
        JSArray files = new JSArray();
        Intent data = result.getData();
        if (result.getResultCode() == Activity.RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                for (int i = 0; i < data.getClipData().getItemCount(); i++)
                    addFile(files, data.getClipData().getItemAt(i).getUri());
            } else if (data.getData() != null) addFile(files, data.getData());
        }
        JSObject response = new JSObject();
        response.put("files", files);
        call.resolve(response);
    }

    @PluginMethod
    public void getThumbnail(PluginCall call) {
        String raw = call.getString("uri");
        if (raw == null) { call.reject("Missing uri"); return; }
        try {
            Uri uri = Uri.parse(raw);
            int w = Math.max(32, Math.min(1024, call.getInt("width", 320)));
            int h = Math.max(32, Math.min(1024, call.getInt("height", 180)));
            Bitmap bitmap;
            if (Build.VERSION.SDK_INT >= 29) {
                bitmap = getContext().getContentResolver().loadThumbnail(uri, new Size(w, h), null);
            } else {
                long id = call.getInt("id", 0);
                bitmap = "image".equals(call.getString("type"))
                    ? MediaStore.Images.Thumbnails.getThumbnail(getContext().getContentResolver(), id, MediaStore.Images.Thumbnails.MINI_KIND, null)
                    : MediaStore.Video.Thumbnails.getThumbnail(getContext().getContentResolver(), id, MediaStore.Video.Thumbnails.MINI_KIND, null);
            }
            if (bitmap == null) { call.reject("Thumbnail unavailable"); return; }
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.JPEG, 78, bytes);
            JSObject response = new JSObject();
            response.put("data", "data:image/jpeg;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP));
            call.resolve(response);
        } catch (Exception e) { call.reject("Thumbnail unavailable", e); }
    }

    @PluginMethod
    public void openExternal(PluginCall call) {
        String uri = call.getString("uri");
        if (uri == null) { call.reject("Missing uri"); return; }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(Uri.parse(uri), call.getString("mime", "video/*"));
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(intent, call.getString("title", "Open with")));
            call.resolve();
        } catch (Exception e) { call.reject("Cannot open media", e); }
    }

    @PluginMethod
    public void openDefaultSettings(PluginCall call) {
        try {
            getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + getContext().getPackageName())));
            call.resolve();
        } catch (Exception e) { call.reject("Cannot open settings", e); }
    }

    public void incoming() { notifyListeners("videoIntent", new JSObject()); }

    @PluginMethod
    public void consumeLaunch(PluginCall call) {
        Intent intent = getActivity().getIntent();
        JSObject response = new JSObject();
        if (intent != null && Intent.ACTION_VIEW.equals(intent.getAction()) && intent.getData() != null) {
            response.put("uri", intent.getData().toString());
            response.put("mime", intent.getType());
            intent.setData(null);
        }
        call.resolve(response);
    }

    @PluginMethod
    public void setOrientation(PluginCall call) {
        String mode = call.getString("mode", "auto");
        int orientation;
        switch (mode) {
            case "landscape": orientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE; break;
            case "landscapeLeft": orientation = ActivityInfo.SCREEN_ORIENTATION_REVERSE_LANDSCAPE; break;
            case "landscapeRight": orientation = ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE; break;
            case "portrait": orientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT; break;
            case "locked": orientation = ActivityInfo.SCREEN_ORIENTATION_LOCKED; break;
            default: orientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
        }
        getActivity().runOnUiThread(() -> getActivity().setRequestedOrientation(orientation));
        call.resolve();
    }

    @PluginMethod
    public void setImmersive(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", false);
        getActivity().runOnUiThread(() -> getActivity().getWindow().getDecorView().setSystemUiVisibility(enabled
            ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            : View.SYSTEM_UI_FLAG_VISIBLE));
        call.resolve();
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", false);
        getActivity().runOnUiThread(() -> {
            if (enabled) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
        call.resolve();
    }

    @PluginMethod
    public void setBrightness(PluginCall call) {
        double value = call.getDouble("value", -1.0);
        getActivity().runOnUiThread(() -> {
            WindowManager.LayoutParams attrs = getActivity().getWindow().getAttributes();
            attrs.screenBrightness = value < 0 ? -1f : (float) Math.min(1, value);
            getActivity().getWindow().setAttributes(attrs);
        });
        call.resolve();
    }
}