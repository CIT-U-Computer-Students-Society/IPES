from django.test import SimpleTestCase
from rest_framework import serializers

from apps.validation import FiniteFloatField, positive_id


class PositiveIdValidationTests(SimpleTestCase):
    def test_accepts_positive_32_bit_ids(self):
        for value in (1, '1', '42', 2147483647, '2147483647'):
            with self.subTest(value=value):
                result = positive_id(value, 'user_id')
                self.assertIsInstance(result, int)
                self.assertEqual(result, int(value))

    def test_invalid_ids_report_the_supplied_field(self):
        for value in (
            '', '   ', 'not-an-id', '12abc', '0', '-1', '-5', '2147483648',
            '99999999999999', '99999999999999999999', 'null', 'NaN',
            '\u0661\u0662\u0663', None,
        ):
            with self.subTest(value=value):
                with self.assertRaises(serializers.ValidationError) as error:
                    positive_id(value, 'selector_id')
                self.assertIn('selector_id', error.exception.detail)


class FiniteFloatFieldValidationTests(SimpleTestCase):
    def test_accepts_finite_numbers(self):
        field = FiniteFloatField()
        for value in (0, -5, 1, 4.999, '3.5', 100.001):
            with self.subTest(value=value):
                self.assertEqual(field.run_validation(value), float(value))

    def test_rejects_non_numeric_and_non_finite_values(self):
        field = FiniteFloatField()
        for value in (
            True, False, 'abc', 'NaN', 'Infinity', '-Infinity',
            float('nan'), float('inf'), float('-inf'), [], {},
        ):
            with self.subTest(value=value):
                with self.assertRaises(serializers.ValidationError):
                    field.run_validation(value)
