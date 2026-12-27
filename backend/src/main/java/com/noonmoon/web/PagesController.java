package com.noonmoon.web;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/** Opening or refreshing any page address returns the React app, which then shows the right page. */
@Controller
public class PagesController {
    @GetMapping({"/", "/login", "/join", "/chat", "/account", "/admin", "/verify", "/forgot", "/reset", "/appeal", "/safety", "/rules", "/privacy", "/terms",
            "/help", "/guides", "/guides/{slug}"})
    public String page() {
        return "forward:/index.html";
    }
}
