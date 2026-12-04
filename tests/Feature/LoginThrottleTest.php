<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Tests\DatabaseTestCase;

class LoginThrottleTest extends DatabaseTestCase
{
    public function test_login_limits_normalized_identities_across_client_changes_and_expires(): void
    {
        User::create(['name' => 'Buyer', 'email' => 'known@example.com', 'password' => Hash::make('valid-test-password')]);

        foreach (['known@example.com', 'unknown@example.com'] as $email) {
            foreach ([10, 11, 10, 12, 11] as $attempt => $client) {
                $this->postJson('/api/login', [
                    'email' => $attempt % 2 === 0 ? $email : ' '.strtoupper($email).' ',
                    'password' => 'wrong-test-password',
                ], $this->ingress($client))->assertUnprocessable()
                    ->assertJsonPath('errors.email.0', 'The email or password is incorrect.');
            }

            $limited = $this->postJson('/api/login', ['email' => $email, 'password' => 'valid-test-password'], $this->ingress(13))
                ->assertTooManyRequests()->assertJsonPath('message', 'Too many sign-in attempts. Wait a minute and try again.')
                ->assertHeader('Retry-After');
            $this->assertGreaterThan(0, (int) $limited->headers->get('Retry-After'));
        }

        $this->postJson('/api/login', ['email' => 'independent@example.com', 'password' => 'wrong-test-password'], $this->ingress(13))
            ->assertUnprocessable();
        $this->travel(61)->seconds();
        $this->postJson('/api/login', ['email' => 'known@example.com', 'password' => 'valid-test-password'], $this->ingress(13))
            ->assertOk()->assertJsonPath('user.email', 'known@example.com');
        $this->assertAuthenticatedAs(User::where('email', 'known@example.com')->firstOrFail());
    }

    public function test_login_source_budget_and_registration_budget_are_independent(): void
    {
        for ($attempt = 0; $attempt < 20; $attempt++) {
            $this->postJson('/api/login', [
                'email' => "attempt-$attempt@example.com", 'password' => 'wrong-test-password',
            ], $this->ingress(20))->assertUnprocessable();
        }

        $credentials = ['email' => 'fresh@example.com', 'password' => 'valid-test-password'];
        $this->postJson('/api/login', $credentials, $this->ingress(20))->assertTooManyRequests()->assertHeader('Retry-After');
        $this->postJson('/api/login', $credentials, $this->ingress(21))->assertUnprocessable();

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson('/api/register', $credentials, $this->ingress(21))->assertUnprocessable();
        }
        $this->postJson('/api/register', $credentials, $this->ingress(21))->assertTooManyRequests();
        $this->postJson('/api/login', $credentials, $this->ingress(21))->assertUnprocessable();

        $this->postJson('/api/register', $credentials + [
            'name' => 'New Buyer', 'password_confirmation' => $credentials['password'],
        ], $this->ingress(20))->assertCreated();
    }

    private function ingress(int $client): array
    {
        return ['X-Forwarded-For' => '192.0.2.'.$client, 'X-Forwarded-Proto' => 'https'];
    }
}
