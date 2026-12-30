package org.sadhana.app;

import android.os.CancellationSignal;

import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialException;

import com.google.android.libraries.identity.googleid.GetGoogleIdOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SadhanaGoogleSignIn")
public class SadhanaGoogleSignInPlugin extends Plugin {
    @PluginMethod
    public void signIn(PluginCall call) {
        String serverClientId = call.getString("serverClientId");
        String nonce = call.getString("nonce");
        if (serverClientId == null || serverClientId.trim().isEmpty()) {
            call.reject("GOOGLE_WEB_CLIENT_ID_NOT_CONFIGURED", "GOOGLE_WEB_CLIENT_ID_NOT_CONFIGURED");
            return;
        }
        if (nonce == null || nonce.trim().isEmpty()) {
            call.reject("GOOGLE_NONCE_MISSING", "GOOGLE_NONCE_MISSING");
            return;
        }

        GetGoogleIdOption googleIdOption = new GetGoogleIdOption.Builder()
                .setFilterByAuthorizedAccounts(false)
                .setServerClientId(serverClientId)
                .setNonce(nonce)
                .build();
        GetCredentialRequest request = new GetCredentialRequest.Builder()
                .addCredentialOption(googleIdOption)
                .build();

        CredentialManager credentialManager = CredentialManager.create(getContext());
        credentialManager.getCredentialAsync(
                getActivity(),
                request,
                new CancellationSignal(),
                getActivity().getMainExecutor(),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(GetCredentialResponse response) {
                        Credential credential = response.getCredential();
                        if (!(credential instanceof CustomCredential)) {
                            call.reject("GOOGLE_CREDENTIAL_TYPE_UNSUPPORTED", "GOOGLE_CREDENTIAL_TYPE_UNSUPPORTED");
                            return;
                        }
                        CustomCredential customCredential = (CustomCredential) credential;
                        if (!GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(customCredential.getType())) {
                            call.reject("GOOGLE_CREDENTIAL_TYPE_UNSUPPORTED", "GOOGLE_CREDENTIAL_TYPE_UNSUPPORTED");
                            return;
                        }
                        try {
                            GoogleIdTokenCredential googleCredential = GoogleIdTokenCredential.createFrom(customCredential.getData());
                            String idToken = googleCredential.getIdToken();
                            if (idToken == null || idToken.isEmpty()) {
                                call.reject("GOOGLE_ID_TOKEN_MISSING", "GOOGLE_ID_TOKEN_MISSING");
                                return;
                            }
                            JSObject result = new JSObject();
                            result.put("idToken", idToken);
                            call.resolve(result);
                        } catch (RuntimeException error) {
                            call.reject("GOOGLE_ID_TOKEN_INVALID", error.getMessage());
                        }
                    }

                    @Override
                    public void onError(GetCredentialException error) {
                        String message = error.getMessage();
                        call.reject("GOOGLE_SIGN_IN_FAILED", message == null ? "GOOGLE_SIGN_IN_FAILED" : message);
                    }
                }
        );
    }
}
