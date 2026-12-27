package com.noonmoon.match;

import com.noonmoon.auth.AuthFilter;
import com.noonmoon.config.AppSettings;
import java.util.Map;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import org.springframework.web.socket.server.HandshakeInterceptor;

@Configuration
@EnableWebSocket
public class SocketConfig implements WebSocketConfigurer {
    private final ChatSocket socket;
    private final AppSettings settings;

    public SocketConfig(ChatSocket socket, AppSettings settings) {
        this.socket = socket;
        this.settings = settings;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(socket, "/ws")
                .setAllowedOrigins(settings.origins.toArray(String[]::new))
                .addInterceptors(new CopyUser());
    }

    /** AuthFilter has already checked the login. This hands the user to the socket. */
    private static final class CopyUser implements HandshakeInterceptor {
        @Override
        public boolean beforeHandshake(ServerHttpRequest req, ServerHttpResponse res, WebSocketHandler handler,
                                       Map<String, Object> attributes) {
            Object user = ((ServletServerHttpRequest) req).getServletRequest().getAttribute(AuthFilter.USER);
            if (user == null) {
                return false;
            }
            attributes.put(AuthFilter.USER, user);
            return true;
        }

        @Override
        public void afterHandshake(ServerHttpRequest req, ServerHttpResponse res, WebSocketHandler handler,
                                   Exception error) {
        }
    }
}
