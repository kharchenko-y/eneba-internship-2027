<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class SessionController
{
    public function show(Request $request): JsonResponse
    {
        return $this->sessionResponse($request);
    }

    public function register(Request $request): JsonResponse
    {
        $this->normalizeEmail($request);
        $data = $request->validate([
            'name' => ['bail', 'required', 'string', 'max:80'],
            'email' => ['bail', 'required', 'string', 'email:rfc', 'max:254', 'unique:users,email'],
            'password' => [...$this->passwordRules(), 'min:8', 'confirmed'],
        ]);

        try {
            $user = User::create([
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => Hash::make($data['password']),
            ]);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['email' => 'An account already uses this email.']);
        }

        Auth::guard('web')->login($user);

        return $this->sessionResponse($request, 201);
    }

    public function login(Request $request): JsonResponse
    {
        $this->normalizeEmail($request);
        $credentials = $request->validate([
            'email' => ['bail', 'required', 'string', 'email:rfc', 'max:254'],
            'password' => $this->passwordRules(),
        ]);

        if (! Auth::guard('web')->attempt($credentials)) {
            throw ValidationException::withMessages(['email' => 'The email or password is incorrect.']);
        }

        return $this->sessionResponse($request);
    }

    public function logout(Request $request): JsonResponse
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return $this->sessionResponse($request);
    }

    private function normalizeEmail(Request $request): void
    {
        $email = $request->input('email');
        if (is_string($email)) {
            $request->merge(['email' => mb_strtolower(trim($email))]);
        }
    }

    private function passwordRules(): array
    {
        return ['bail', 'required', 'string', static function (string $attribute, string $value, \Closure $fail): void {
            if (strlen($value) > 72 || str_contains($value, "\0")) {
                $fail('Use a password of at most 72 bytes without null characters.');
            }
        }];
    }

    private function sessionResponse(Request $request, int $status = 200): JsonResponse
    {
        return response()->json([
            'user' => $request->user('web')?->only(['id', 'name', 'email']),
            'csrf_token' => $request->session()->token(),
        ], $status, headers: ['Cache-Control' => 'no-store']);
    }
}
